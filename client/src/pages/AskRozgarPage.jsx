import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bug,
  Database,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import {
  getCompatibilityInfo,
  useSpeechToText,
  useTextToSpeech,
} from 'speech-to-speech';
import { cleanTextForTTS } from 'speech-to-speech/tts';
import { apiRequest } from '../api/client';
import { JobDescription } from '../components/JobDescription';
import { useAuth } from '../context/AuthContext';
import {
  formatEmploymentType,
  formatJobDuration,
  formatWage,
} from '../utils/locations';

const SAMPLE_QUESTIONS = [
  'What jobs are near me?',
  'What is my rating?',
  'What happened with my last application?',
  'Which of those pays the most?',
];

export function AskRozgarPage({ coords }) {
  const { user } = useAuth();
  const [assistantState, setAssistantState] = useState('idle'); // idle | listening | thinking | speaking | error
  const [liveCaption, setLiveCaption] = useState('');
  const [textInput, setTextInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [latestDebug, setLatestDebug] = useState(null);
  const [showDebug, setShowDebug] = useState(false);
  const [allChunks, setAllChunks] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [compat, setCompat] = useState({ stt: true, tts: true, browser: 'Chrome' });

  const historyRef = useRef([]);
  const tts = useTextToSpeech();

  useEffect(() => {
    try {
      setCompat(getCompatibilityInfo());
    } catch {
      // Ignore if unavailable
    }

    void tts
      .initialize({
        voiceId: 'en_US-hfc_female-medium',
        autoPlay: true,
        enableWasmCache: true,
      })
      .catch(() => {
        // Fallback handled in speakAnswer
      });

    return () => {
      try {
        tts.stopSpeaking();
      } catch {
        // Ignore cleanup errors
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (assistantState === 'speaking' && !tts.isPlaying) {
      const timer = setTimeout(() => {
        if (!tts.isPlaying) {
          setAssistantState('idle');
        }
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [tts.isPlaying, assistantState]);

  const speakAnswer = useCallback(
    async (rawText) => {
      const spokenText = cleanTextForTTS(rawText);
      if (!spokenText) {
        setAssistantState('idle');
        return;
      }

      setAssistantState('speaking');
      try {
        if (tts.isReady()) {
          await tts.speakSentences(spokenText);
          return;
        }
      } catch {
        // Fall through to browser speechSynthesis fallback
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = 'en-IN';
        utter.onend = () => setAssistantState('idle');
        utter.onerror = () => setAssistantState('idle');
        window.speechSynthesis.speak(utter);
      } else {
        setAssistantState('idle');
      }
    },
    [tts]
  );

  const askBackend = useCallback(
    async (questionText) => {
      const cleanQ = String(questionText || '').trim();
      if (!cleanQ) {
        setAssistantState('idle');
        return;
      }

      setErrorMsg('');
      setLiveCaption('');
      setAssistantState('thinking');

      const recentHistory = historyRef.current.slice(-6);
      setMessages((prev) => [...prev, { role: 'user', content: cleanQ }]);

      try {
        const data = await apiRequest('/assistant/ask', {
          method: 'POST',
          body: {
            question: cleanQ,
            lat: coords?.lat ?? null,
            lng: coords?.lng ?? null,
            radiusKm: 5,
            history: recentHistory,
          },
        });

        const reply = data.answer || 'I could not find that in your records.';
        historyRef.current = [
          ...recentHistory,
          { role: 'user', content: cleanQ },
          { role: 'assistant', content: reply },
        ].slice(-8);

        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: reply, debug: data.debug },
        ]);
        setLatestDebug(data.debug || null);
        await speakAnswer(reply);
      } catch (err) {
        setErrorMsg(err.message);
        setAssistantState('error');
      }
    },
    [coords, speakAnswer]
  );

  const stt = useSpeechToText({
    onInterimTranscript: (partial) => {
      setLiveCaption(partial);
    },
    onFinalTranscript: (finalText) => {
      void askBackend(finalText);
    },
    onLog: (msg, level) => {
      if (level === 'error') {
        setErrorMsg(msg);
        setAssistantState('error');
      }
    },
  });

  const handleMicToggle = () => {
    setErrorMsg('');
    if (assistantState === 'listening') {
      stt.stopTranscript();
      return;
    }

    if (assistantState === 'speaking') {
      try {
        tts.stopSpeaking();
      } catch {
        // Ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setAssistantState('idle');
      return;
    }

    if (!compat.stt) {
      setErrorMsg(
        `Voice input is not supported in ${compat.browser}. Use Chrome/Edge or type below.`
      );
      setAssistantState('error');
      return;
    }

    setLiveCaption('');
    setAssistantState('listening');
    stt.startTranscript({
      continueOnSilence: false,
      silenceThresholdMs: 1600,
      language: 'en-IN',
    });
  };

  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (!textInput.trim() || assistantState === 'thinking') return;
    const q = textInput;
    setTextInput('');
    void askBackend(q);
  };

  const loadAllIndexedChunks = async () => {
    try {
      const data = await apiRequest('/assistant/chunks');
      setAllChunks(data);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const reindexMyChunks = async () => {
    setErrorMsg('');
    try {
      await apiRequest('/assistant/reindex', { method: 'POST' });
      await loadAllIndexedChunks();
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="page-container-narrow stack-lg" style={{ margin: '0 auto' }}>
      <div className="row-between">
        <div>
          <h1 className="page-title">Ask Rozgar</h1>
          <p className="muted">Voice assistant grounded in your applications, ratings, and nearby jobs.</p>
        </div>
        <span className="badge badge-neutral">
          {coords ? 'GPS Active' : 'Personal Records'}
        </span>
      </div>

      {/* Voice Stage */}
      <div className="voice-stage">
        <button
          type="button"
          className={`mic-button ${assistantState}`}
          onClick={handleMicToggle}
          disabled={assistantState === 'thinking'}
          aria-label="Ask Rozgar microphone"
        >
          {assistantState === 'listening' ? (
            <>
              <MicOff size={30} />
              <span style={{ fontSize: '0.78rem' }}>Listening...</span>
            </>
          ) : assistantState === 'thinking' ? (
            <>
              <Loader2 size={30} className="spin" />
              <span style={{ fontSize: '0.78rem' }}>Thinking...</span>
            </>
          ) : assistantState === 'speaking' ? (
            <>
              <Square size={26} />
              <span style={{ fontSize: '0.78rem' }}>Stop</span>
            </>
          ) : (
            <>
              <Mic size={32} />
              <span style={{ fontSize: '0.78rem' }}>Tap to Speak</span>
            </>
          )}
        </button>

        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <span
            className="badge"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#ffffff' }}
          >
            Status: {assistantState}
          </span>
          <span
            className="badge"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#ffffff' }}
          >
            Voice: {tts.ready ? 'Piper Neural TTS' : tts.initializing ? 'Loading...' : 'Browser TTS'}
          </span>
        </div>

        {liveCaption && (
          <div
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.1)',
              padding: '10px 14px',
              borderRadius: 12,
              fontStyle: 'italic',
              fontSize: '0.92rem',
            }}
          >
            &ldquo;{liveCaption}&rdquo;
          </div>
        )}
      </div>

      {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

      {/* Conversation Workspace */}
      <div className="card stack-md">
        {messages.length === 0 ? (
          <div className="stack-sm">
            <span className="caption" style={{ fontWeight: 600 }}>Try asking</span>
            <div className="grid-2" style={{ gap: 8 }}>
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 500 }}
                  disabled={assistantState === 'thinking'}
                  onClick={() => void askBackend(q)}
                >
                  &ldquo;{q}&rdquo;
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="stack-sm">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`chat-bubble ${
                  m.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-assistant'
                } stack-xs`}
              >
                <div className="row-between">
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, opacity: 0.75 }}>
                    {m.role === 'user' ? user?.name || 'You' : 'Ask Rozgar'}
                  </span>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 26, padding: '2px 8px', fontSize: '0.74rem' }}
                      onClick={() => void speakAnswer(m.content)}
                    >
                      <Volume2 size={13} /> Replay
                    </button>
                  )}
                </div>
                <p style={{ fontSize: '0.94rem' }}>{m.content}</p>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            className="input"
            placeholder="Or type a question..."
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={assistantState === 'thinking' || !textInput.trim()}
            aria-label="Send question"
          >
            <Send size={17} />
          </button>
        </form>
      </div>

      {/* Collapsible RAG Retrieval Inspector */}
      <div className="card stack-sm" style={{ padding: 16 }}>
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bug size={16} color="var(--ink-secondary)" />
            <strong style={{ fontSize: '0.9rem' }}>RAG Retrieval Inspector</strong>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowDebug((v) => !v)}
            >
              {showDebug ? 'Hide Trace' : 'Show Trace'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadAllIndexedChunks}>
              <Database size={14} /> My Chunks
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reindexMyChunks}>
              Re-index
            </button>
          </div>
        </div>

        {showDebug && latestDebug && (
          <div className="stack-sm" style={{ fontSize: '0.84rem', paddingTop: 8 }}>
            <div className="divider" />
            <div className="row-wrap">
              <span className="badge badge-primary">User: {latestDebug.userIdFiltered}</span>
              <span className="badge badge-neutral">{latestDebug.retrievalMode}</span>
              <span className="badge badge-neutral">
                {latestDebug.chatModel} / {latestDebug.embeddingModel}
              </span>
              <span className="badge badge-neutral tabular">{latestDebug.latencyMs} ms</span>
            </div>

            <div className="caption">
              Indexed: {latestDebug.totalUserChunks} | Selected top-k: {latestDebug.retrievedChunks?.length || 0} | Filtered out: {latestDebug.filteredOutCount}
            </div>

            {latestDebug.retrievedChunks?.length > 0 ? (
              latestDebug.retrievedChunks.map((c, idx) => (
                <div key={c._id || idx} className="surface-subtle stack-xs">
                  <div className="row-between">
                    <span className="badge badge-accent">{c.sourceType}</span>
                    <span className="caption tabular" style={{ fontWeight: 700 }}>
                      Vector {c.vectorScore} • Rerank {c.rerankScore}
                    </span>
                  </div>
                  <div>{c.text}</div>
                  <div className="caption">Why: {c.whySelected}</div>
                </div>
              ))
            ) : (
              <div className="alert alert-info">
                No personal chunks passed the relevance threshold for this query.
              </div>
            )}

            {latestDebug.nearbyJobsUsed?.length > 0 && (
              <div className="stack-xs">
                <strong style={{ fontSize: '0.82rem' }}>Nearby Open Jobs Context:</strong>
                {latestDebug.nearbyJobsUsed.map((j) => (
                  <div key={j.id} className="caption">
                    • {j.typeOfWork} at {j.address} ({j.distanceKm} km,{' '}
                    {formatWage(j.wageAmount, j.wageUnit)}, {formatEmploymentType(j.employmentType, j.workingHoursPerDay, j.workingDaysPerWeek)},{' '}
                    {formatJobDuration(j.duration, j.durationMonths, j.durationDays)})
                    <JobDescription job={j} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showDebug && !latestDebug && (
          <p className="caption">Ask a question above to inspect retrieved chunks and scores.</p>
        )}

        {allChunks && (
          <div className="stack-xs" style={{ fontSize: '0.83rem', paddingTop: 6 }}>
            <div className="divider" />
            <strong>
              Indexed Records for {user?.name} ({allChunks.count})
            </strong>
            {allChunks.chunks.length === 0 ? (
              <p className="caption">No chunks indexed yet.</p>
            ) : (
              allChunks.chunks.map((c) => (
                <div key={c.id} className="surface-subtle">
                  <span className="badge badge-neutral" style={{ marginRight: 6 }}>
                    {c.sourceType}
                  </span>
                  <span className="caption" style={{ marginRight: 6 }}>
                    ({c.embeddingDims}d)
                  </span>
                  {c.text}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
