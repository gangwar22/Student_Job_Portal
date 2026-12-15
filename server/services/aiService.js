/**
 * AI Service: Embeddings & Grounded LLM Generation
 * Supports Google Gemini (default) and OpenAI via environment variables.
 * API keys are always read from process.env and never hardcoded.
 */

function resolveProvider() {
  const configured = (process.env.AI_PROVIDER || '').toLowerCase().trim();
  if (configured === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (configured === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

export function getActiveAiInfo() {
  const provider = resolveProvider();
  if (provider === 'gemini') {
    return {
      provider: 'gemini',
      chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
      embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
    };
  }
  if (provider === 'openai') {
    return {
      provider: 'openai',
      chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
      embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
    };
  }
  return { provider: null, chatModel: null, embeddingModel: null };
}

async function embedWithGemini(text, modelName) {
  const apiKey = process.env.GEMINI_API_KEY;
  const callModel = async (model) => {
    const cleanModel = model.replace(/^models\//, '');
    const body = {
      model: `models/${cleanModel}`,
      content: { parts: [{ text }] },
    };
    if (cleanModel.includes('gemini-embedding')) {
      body.outputDimensionality = 768;
    }
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:embedContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    return resp;
  };

  let resp = await callModel(modelName);
  // Fallback if text-embedding-004 is unavailable for a newer API key
  if (resp.status === 404 && modelName !== 'gemini-embedding-001') {
    resp = await callModel('gemini-embedding-001');
  }

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini embedding error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Gemini embedding response did not contain vector values.');
  }
  return values;
}

async function embedWithOpenAI(text, modelName) {
  const apiKey = process.env.OPENAI_API_KEY;
  const resp = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      input: text,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenAI embedding error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const values = data?.data?.[0]?.embedding;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('OpenAI embedding response did not contain vector values.');
  }
  return values;
}

/**
 * Generate a dense vector embedding for a text string.
 */
export async function embedText(text) {
  const info = getActiveAiInfo();
  if (!info.provider) {
    throw new Error(
      'AI API key not configured. Please set GEMINI_API_KEY or OPENAI_API_KEY in server/.env.'
    );
  }
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    throw new Error('Cannot embed empty text.');
  }

  if (info.provider === 'gemini') {
    return embedWithGemini(cleanText, info.embeddingModel);
  }
  return embedWithOpenAI(cleanText, info.embeddingModel);
}

/**
 * Strip markdown/symbols so Piper neural TTS speaks naturally.
 */
function sanitizeForSpeech(text) {
  return String(text || '')
    .replace(/[*_`#>~]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function chatWithGemini({ systemPrompt, input, modelName }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const cleanModel = modelName.replace(/^models\//, '');
  const resp = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model: cleanModel,
      system_instruction: systemPrompt,
      input,
      store: false,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini chat error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  if (data?.status === 'failed') {
    const errMsg = data?.errors?.[0]?.message || 'Gemini interaction failed.';
    throw new Error(`Gemini chat error: ${errMsg}`);
  }

  const steps = Array.isArray(data?.steps) ? data.steps : [];
  let text = '';
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step?.type !== 'model_output') {
      if (text) break;
      continue;
    }
    const stepText = (Array.isArray(step.content) ? step.content : [])
      .filter((part) => part?.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('');
    text = stepText + text;
  }

  if (!text.trim()) {
    throw new Error('Gemini returned an empty response.');
  }
  return sanitizeForSpeech(text);
}

async function chatWithOpenAI({ systemPrompt, messages, modelName }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
      temperature: 0.2,
      max_tokens: 220,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenAI chat error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenAI returned an empty response.');
  }
  return sanitizeForSpeech(text);
}

/**
 * Generate a short, spoken-friendly answer strictly grounded in retrieved chunks and nearby jobs.
 */
export async function generateGroundedAnswer({
  question,
  userName,
  retrievedChunks = [],
  nearbyJobs = [],
  history = [],
}) {
  const info = getActiveAiInfo();
  if (!info.provider) {
    throw new Error(
      'AI API key not configured. Please set GEMINI_API_KEY or OPENAI_API_KEY in server/.env.'
    );
  }

  // Hard guardrail: if there is zero retrieved personal data AND zero nearby jobs, don't call LLM to guess
  if (retrievedChunks.length === 0 && nearbyJobs.length === 0) {
    return 'I could not find that in your records or nearby open jobs.';
  }

  const chunkContext =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map((c, idx) => `[Record ${idx + 1} | ${c.sourceType}] ${c.text}`)
          .join('\n')
      : 'None found for this question.';

  const nearbyContext =
    nearbyJobs.length > 0
      ? nearbyJobs
          .map(
            (j, idx) => {
              const details = [
                j.jobSector === 'it' && `IT role: ${j.itRole || j.typeOfWork}`,
                j.jobSector === 'it' && j.technologySkills?.length && `Technology skills: ${j.technologySkills.join(', ')}`,
                j.jobSector === 'it' && j.requiredExperience && `Required experience: ${j.requiredExperience}`,
                j.description && `Overview: ${j.description}`,
                j.responsibilities && `Responsibilities: ${j.responsibilities}`,
                j.requirements && `Requirements: ${j.requirements}`,
                j.benefits && `Benefits: ${j.benefits}`,
              ]
                .filter(Boolean)
                .join('; ');
              const scheduleParts = [
                j.employmentType === 'part_time' ? 'part-time' : 'full-time',
                j.workingHoursPerDay && `${j.workingHoursPerDay} hrs/day`,
                j.workingDaysPerWeek && `${j.workingDaysPerWeek} days/week`,
              ].filter(Boolean);
              return `[Nearby Job ${idx + 1}] ${j.typeOfWork} at ${j.address}, ${j.distanceKm} km away, pays Rs ${j.wageAmount} ${j.wageUnit.replace('_', ' ')}, ${scheduleParts.join(', ')}, timing ${j.timing}, duration ${j.duration}, recruiter ${j.recruiter?.name || 'Recruiter'} (${j.recruiter?.ratingCount > 0 ? `${j.recruiter.averageRating.toFixed(1)} stars` : 'New'}). ${details}`;
            }
          )
          .join('\n')
      : 'No nearby open jobs available or location not shared.';

  const systemPrompt = [
    `You are Ask Rozgar, a helpful voice assistant for ${userName || 'the user'} on the Rozgar job platform.`,
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using the WORKER RECORDS and NEARBY OPEN JOBS provided in the context.',
    '2. Never invent, guess, or assume any job, wage, rating, or application status not explicitly present in the context.',
    '3. If the question asks about the user\'s applications, ratings, or past work and WORKER RECORDS says "None found" or lacks the answer, reply: "I could not find that in your records."',
    '4. If the question asks about another user or anything unrelated to Rozgar jobs, applications, or ratings, reply: "I could not find that in your records."',
    '5. If the question asks about nearby or open jobs and NEARBY OPEN JOBS says none are available, reply: "I could not find any open jobs near your location right now."',
    '6. Output 1 to 3 short, natural spoken sentences in plain text. Never use markdown, bullet points, asterisks, emojis, or special symbols.',
  ].join('\n');

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
    : [];

  const groundedUserTurn = [
    'WORKER RECORDS (retrieved specifically for this logged-in user):',
    chunkContext,
    '',
    'NEARBY OPEN JOBS (public jobs near user location):',
    nearbyContext,
    '',
    `USER QUESTION: ${question}`,
  ].join('\n');

  if (info.provider === 'gemini') {
    const input = [
      ...safeHistory.map((m) => ({
        type: m.role === 'assistant' ? 'model_output' : 'user_input',
        content: [{ type: 'text', text: m.content }],
      })),
      {
        type: 'user_input',
        content: [{ type: 'text', text: groundedUserTurn }],
      },
    ];
    return chatWithGemini({ systemPrompt, input, modelName: info.chatModel });
  }

  const messages = [
    ...safeHistory.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: groundedUserTurn },
  ];
  return chatWithOpenAI({ systemPrompt, messages, modelName: info.chatModel });
}
