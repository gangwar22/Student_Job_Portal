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
import { useAuth } from '../context/AuthContext';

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
        `Voice input is not supported in ${compat.browser}. Use Chrome/Edge or type your question below.`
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
    <div className="stack-md">
      {/* Voice Hero Stage */}
      <div className="hero-card stack-md" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Ask Rozgar Voice Assistant</h2>
          <p className="muted">
            Speak in your own words to check nearby jobs, ratings, or application status.
          </p>
        </div>

        <button
          type="button"
          className={`mic-button ${assistantState}`}
          onClick={handleMicToggle}
          disabled={assistantState === 'thinking'}
          aria-label="Ask Rozgar microphone"
        >
          {assistantState === 'listening' ? (
            <>
              <MicOff size={34} />
              <span style={{ fontSize: '0.82rem' }}>Listening...</span>
            </>
          ) : assistantState === 'thinking' ? (
            <>
              <Loader2 size={34} className="spin" />
              <span style={{ fontSize: '0.82rem' }}>Thinking...</span>
            </>
          ) : assistantState === 'speaking' ? (
            <>
              <Square size={30} />
              <span style={{ fontSize: '0.82rem' }}>Stop Voice</span>
            </>
          ) : (
            <>
              <Mic size={36} />
              <span style={{ fontSize: '0.82rem' }}>Tap to Speak</span>
            </>
          )}
        </button>

        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <span
            className="badge"
            style={{ background: 'rgba(255,255,255,0.2)', color: '#ffffff' }}
          >
            State: {assistantState}
          </span>
          <span
            className="badge"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff' }}
          >
            Piper TTS: {tts.ready ? 'Ready' : tts.initializing ? 'Loading...' : 'Fallback'}
          </span>
          <span
            className="badge"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff' }}
          >
            {coords ? 'GPS Ready' : 'Personal Records Mode'}
          </span>
        </div>

        {liveCaption && (
          <div
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.14)',
              padding: '10px 14px',
              borderRadius: 12,
              fontStyle: 'italic',
            }}
          >
            &ldquo;{liveCaption}&rdquo;
          </div>
        )}
      </div>

      {/* Prompt Suggestions & Text Input */}
      <div className="card stack-sm">
        {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

        <div className="row-wrap">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="chip"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.8rem' }}
              disabled={assistantState === 'thinking'}
              onClick={() => void askBackend(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 8, width: '100%' }}>
          <input
            type="text"
            className="input"
            placeholder="Or type a question here..."
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={assistantState === 'thinking' || !textInput.trim()}
            aria-label="Send question"
          >
            <Send size={18} />
          </button>
        </form>
      </div>

      {/* Conversation Chat Bubbles */}
      {messages.length > 0 && (
        <div className="stack-sm">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`chat-bubble ${
                m.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-assistant'
              } stack-sm`}
            >
              <div className="row-between">
                <strong
                  style={{
                    fontSize: '0.76rem',
                    opacity: 0.8,
                  }}
                >
                  {m.role === 'user' ? user?.name || 'You' : 'Ask Rozgar'}
                </strong>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ minHeight: 28, padding: '2px 10px', fontSize: '0.74rem' }}
                    onClick={() => void speakAnswer(m.content)}
                  >
                    <Volume2 size={13} /> Replay
                  </button>
                )}
              </div>
              <p style={{ fontSize: '0.96rem' }}>{m.content}</p>
            </div>
          ))}
        </div>
      )}

      {/* RAG Retrieval Debug Panel */}
      <div className="card stack-sm">
        <div className="row-between">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bug size={18} color="var(--primary)" />
            <strong>RAG Retrieval Debug View</strong>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowDebug((v) => !v)}
            >
              {showDebug ? 'Hide Details' : 'Show Why Answer'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadAllIndexedChunks}>
              <Database size={14} /> My Chunks
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={reindexMyChunks}>
              Re-index
            </button>
          </div>
        </div>

        {showDebug && latestDebug && (
          <div className="stack-sm" style={{ fontSize: '0.85rem' }}>
            <div className="divider" />
            <div className="row-wrap">
              <span className="badge badge-primary">User Filter: {latestDebug.userIdFiltered}</span>
              <span className="badge badge-neutral">Mode: {latestDebug.retrievalMode}</span>
              <span className="badge badge-neutral">
                Model: {latestDebug.chatModel} / {latestDebug.embeddingModel}
              </span>
              <span className="badge badge-neutral">{latestDebug.latencyMs} ms</span>
            </div>

            <div className="muted">
              Total indexed chunks for you: {latestDebug.totalUserChunks} | Selected top-k:{' '}
              {latestDebug.retrievedChunks?.length || 0} | Filtered out:{' '}
              {latestDebug.filteredOutCount}
            </div>

            {latestDebug.retrievedChunks?.length > 0 ? (
              latestDebug.retrievedChunks.map((c, idx) => (
                <div
                  key={c._id || idx}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: 'var(--surface-alt)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <span className="badge badge-accent">{c.sourceType}</span>
                    <span style={{ fontWeight: 700 }}>
                      Vector: {c.vectorScore} | Rerank: {c.rerankScore}
                    </span>
                  </div>
                  <div style={{ marginBottom: 4 }}>{c.text}</div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Why selected: {c.whySelected}
                  </div>
                </div>
              ))
            ) : (
              <div className="alert alert-info">
                No personal chunks passed the relevance threshold for this query.
              </div>
            )}

            {latestDebug.nearbyJobsUsed?.length > 0 && (
              <div className="stack-sm">
                <strong>Nearby Open Jobs Passed as Context:</strong>
                {latestDebug.nearbyJobsUsed.map((j) => (
                  <div key={j.id} className="muted">
                    • {j.typeOfWork} at {j.address} ({j.distanceKm} km, Rs {j.wageAmount})
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showDebug && !latestDebug && (
          <p className="muted">Ask a question above to inspect retrieved chunks and scores.</p>
        )}

        {allChunks && (
          <div className="stack-sm" style={{ fontSize: '0.84rem', marginTop: 6 }}>
            <div className="divider" />
            <strong>
              Indexed RAG Chunks for {user?.name} ({allChunks.count}):
            </strong>
            {allChunks.chunks.length === 0 ? (
              <p className="muted">No chunks indexed yet. Apply to a job or receive a rating.</p>
            ) : (
              allChunks.chunks.map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: 8,
                    borderRadius: 8,
                    background: 'var(--surface-alt)',
                  }}
                >
                  <span className="badge badge-neutral" style={{ marginRight: 6 }}>
                    {c.sourceType}
                  </span>
                  <span className="muted" style={{ marginRight: 6 }}>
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
