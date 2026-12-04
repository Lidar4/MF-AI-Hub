import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Square, Loader2, AlertTriangle, Plus, MessageSquare } from 'lucide-react';
import { api, streamChat, ApiError, type Capabilities, type Conversation, type Message } from '../lib/api';

type Props = { capabilities: Capabilities | null };

/**
 * Real chat: streams from the server SSE endpoint and persists history.
 * When no provider has a server-side key it says so plainly instead of
 * producing a demo answer.
 */
export function ChatPanel({ capabilities }: Props) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState('');
  const [loading, setLoading] = useState(true);
  /** Set once a live turn begins; prevents a stale history fetch from dropping it. */
  const liveTranscriptRef = useRef(false);

  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<(() => void) | null>(null);

  const configured = (capabilities?.providers ?? []).filter(p => p?.configured);
  const selected = configured.find(p => p.id === provider) ?? configured[0] ?? null;
  const model = selected?.defaultModel ?? '';

  useEffect(() => {
    if (!provider && configured.length > 0) setProvider(configured[0].id);
  }, [configured, provider]);

  const loadConversations = useCallback(async () => {
    try {
      const { conversations: list } = await api.conversations();
      setConversations(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load conversations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadConversations(); }, [loadConversations]);

  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    // While a reply is streaming, the local message list is authoritative.
    // Reloading history here would discard the in-flight assistant text.
    if (streaming || liveTranscriptRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const { messages: history } = await api.conversation(activeId);
        // Never trust the response shape: a malformed payload must not crash the view.
        if (!cancelled) setMessages(Array.isArray(history) ? history : []);
      } catch {
        if (!cancelled) setError('Could not load that conversation.');
      }
    })();
    return () => { cancelled = true; };
  }, [activeId]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  function send() {
    const text = draft.trim();
    if (!text || streaming || !selected) return;

    setError(null);
    setDraft('');
    setStreaming(true);
    liveTranscriptRef.current = true;

    const userMessage: Message = {
      id: `local-${Date.now()}`, role: 'user', content: text, created_at: new Date().toISOString()
    };
    const assistantId = `stream-${Date.now()}`;
    setMessages(prev => [...prev, userMessage, { id: assistantId, role: 'assistant', content: '', created_at: new Date().toISOString() }]);

    const handle = streamChat(
      { message: text, provider: selected.id, model, conversationId: activeId ?? undefined },
      event => {
        if (event.type === 'conversation') {
          setActiveId(event.conversationId);
          void loadConversations();
        } else if (event.type === 'delta') {
          setMessages(prev => prev.map(m =>
            m.id === assistantId ? { ...m, content: m.content + event.text } : m
          ));
        } else if (event.type === 'error') {
          setError(event.message);
          // Drop the empty placeholder so no fake answer is left behind.
          setMessages(prev => prev.filter(m => !(m.id === assistantId && m.content === '')));
        } else if (event.type === 'done') {
          setStreaming(false);
          void loadConversations();
        }
      }
    );

    abortRef.current = handle.abort;
    void handle.done.finally(() => {
      setStreaming(false);
      abortRef.current = null;
      setMessages(prev => prev.filter(m => !(m.id === assistantId && m.content === '')));
    });
  }

  function stop() {
    abortRef.current?.();
    setStreaming(false);
  }

  if (loading) {
    return <div className="panel placeholder"><Loader2 className="spin" aria-hidden="true"/> Loading conversations…</div>;
  }

  if (configured.length === 0) {
    return (
      <section className="panel empty-state">
        <AlertTriangle size={26} aria-hidden="true"/>
        <h3>No AI provider is configured</h3>
        <p>
          Chat needs a server-side provider key. Set one of{' '}
          <code>OPENAI_API_KEY</code>, <code>OPENROUTER_API_KEY</code> or <code>ANTHROPIC_API_KEY</code>{' '}
          in the server environment and restart. Nothing here will invent a reply in the meantime.
        </p>
      </section>
    );
  }

  return (
    <div className="chat-layout">
      <aside className="convo-list" aria-label="Conversations">
        <button className="primary-btn compact wide" onClick={() => { liveTranscriptRef.current = false; setActiveId(null); setMessages([]); }}>
          <Plus size={15} aria-hidden="true"/> New chat
        </button>
        {conversations.length === 0 && <p className="muted small">No conversations yet.</p>}
        {conversations.map(c => (
          <button
            key={c.id}
            className={`convo-item ${c.id === activeId ? 'active' : ''}`}
            aria-current={c.id === activeId ? 'true' : undefined}
            onClick={() => { liveTranscriptRef.current = false; setActiveId(c.id); }}
          >
            <MessageSquare size={14} aria-hidden="true"/>
            <span>{c.title}</span>
          </button>
        ))}
      </aside>

      <section className="chat-panel" aria-labelledby="chat-title">
        <div className="chat-top">
          <div className="agent-avatar" aria-hidden="true"><Sparkles/></div>
          <div>
            <b id="chat-title">MF Assistant</b>
            <small><span className="live-dot" aria-hidden="true"/> {selected?.label} · {model}</small>
          </div>
          <select
            className="provider-select"
            aria-label="Provider"
            value={selected?.id ?? ''}
            onChange={e => setProvider(e.target.value)}
          >
            {configured.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>

        <div className="chat-messages" ref={logRef} role="log" aria-live="polite" aria-relevant="additions text">
          <span className="sr-only">Conversation with MF Assistant</span>
          {messages.length === 0 && (
            <p className="muted small">Send a message to start. Replies stream from {selected?.label}.</p>
          )}
          {messages.map(m => (
            <div className={`message ${m.role}`} key={m.id}>
              <div className="message-avatar" aria-hidden="true">{m.role === 'assistant' ? <Sparkles size={15}/> : 'You'}</div>
              <div className="bubble">{m.content || (streaming ? '…' : '')}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="alert error" role="alert">
            <AlertTriangle size={15} aria-hidden="true"/><span>{error}</span>
          </div>
        )}

        <div className="chat-compose">
          <textarea
            aria-label="Message MF Assistant"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
            }}
            placeholder={`Message ${selected?.label ?? 'assistant'}…`}
            rows={2}
          />
          {streaming
            ? <button className="send-btn stop" onClick={stop} aria-label="Stop generating"><Square size={14} aria-hidden="true"/></button>
            : <button className="send-btn" onClick={send} aria-label="Send message" disabled={!draft.trim()}><Send size={17} aria-hidden="true"/></button>}
          <small>Enter to send · Shift+Enter for a new line</small>
        </div>
      </section>
    </div>
  );
}
