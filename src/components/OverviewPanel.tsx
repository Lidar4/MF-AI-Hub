import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bot, Boxes, Check, MessageSquare, Settings, Workflow, Zap } from 'lucide-react';
import { api, type Capabilities, type Task } from '../lib/api';

type Props = { capabilities: Capabilities | null; query: string; onNavigate: (page: 'Chat' | 'Agents' | 'Plugins' | 'Tasks' | 'Settings') => void };

/** Overview shows live counts from the API — no placeholder figures. */
export function OverviewPanel({ capabilities, query, onNavigate }: Props) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [agents, setAgents] = useState<number | null>(null);
  const [plugins, setPlugins] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [t, a, p] = await Promise.all([api.tasks(), api.agents(), api.plugins()]);
        if (cancelled) return;
        setTasks(t.tasks);
        setAgents(a.agents.length);
        setPlugins(p.plugins.length);
      } catch {
        if (!cancelled) setError('Could not load workspace data.');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const term = query.trim().toLowerCase();
  const filteredTasks = (tasks ?? []).filter(t =>
    !term || t.title.toLowerCase().includes(term) || t.status.toLowerCase().includes(term)
  );
  const completed = (tasks ?? []).filter(t => t.status === 'succeeded').length;
  const configured = capabilities?.providers.filter(p => p.configured).length ?? 0;

  const stats = [
    { icon: Bot, label: 'Agents', value: agents, note: 'saved', tone: 'purple', page: 'Agents' as const },
    { icon: Boxes, label: 'Plugins', value: plugins, note: 'installed', tone: 'blue', page: 'Plugins' as const },
    { icon: Activity, label: 'Tasks', value: tasks?.length ?? null, note: `${completed} succeeded`, tone: 'green', page: 'Tasks' as const },
    { icon: Zap, label: 'AI providers', value: configured, note: configured ? 'configured' : 'set a key', tone: 'amber', page: 'Settings' as const }
  ];

  return (
    <>
      {error && <div className="alert error" role="alert"><AlertTriangle size={15} aria-hidden="true"/><span>{error}</span></div>}

      <div className="stat-grid">
        {stats.map(s => (
          <button className="stat-card button" key={s.label} onClick={() => onNavigate(s.page)}>
            <div className={`stat-icon ${s.tone}`} aria-hidden="true"><s.icon size={18}/></div>
            <div className="stat-value">{s.value === null ? '—' : s.value}</div>
            <b>{s.label}</b>
            <small>{s.note}</small>
          </button>
        ))}
      </div>

      {configured === 0 && (
        <section className="panel empty-state compact" role="status">
          <AlertTriangle size={20} aria-hidden="true"/>
          <h3>Finish setup to enable AI</h3>
          <p>
            Add a provider key on the server (<code>OPENAI_API_KEY</code>, <code>OPENROUTER_API_KEY</code> or
            {' '}<code>ANTHROPIC_API_KEY</code>) and restart. Until then chat and task runs will refuse rather than
            return a simulated answer.
          </p>
          <button className="primary-btn compact" onClick={() => onNavigate('Settings')}>
            <Settings size={15} aria-hidden="true"/> View connection status
          </button>
        </section>
      )}

      <div className="section-grid">
        <section className="panel" aria-labelledby="recent-tasks-title">
          <div className="panel-head">
            <div><h3 id="recent-tasks-title">Recent tasks</h3><p>Newest first</p></div>
            <button className="text-btn" onClick={() => onNavigate('Tasks')}>View all <span aria-hidden="true">→</span></button>
          </div>
          {tasks === null && <p className="muted small">Loading…</p>}
          {tasks !== null && filteredTasks.length === 0 && (
            <p className="muted small">{term ? 'No tasks match your search.' : 'No tasks yet. Create one on the Tasks page.'}</p>
          )}
          <div className="task-list">
            {filteredTasks.slice(0, 4).map(t => (
              <div className="task-row" key={t.id}>
                <div className={`task-check ${t.status === 'succeeded' ? 'done' : ''}`} aria-hidden="true">
                  {t.status === 'succeeded' ? <Check size={14}/> : <span/>}
                </div>
                <div className="task-info"><b>{t.title}</b><small>{t.status}</small></div>
                <span className={`status status-${t.status}`}>{t.status}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel" aria-labelledby="quick-actions-title">
          <div className="panel-head"><div><h3 id="quick-actions-title">Quick actions</h3><p>Jump straight in</p></div></div>
          <div className="quick-actions">
            <button className="quick-row" onClick={() => onNavigate('Chat')}>
              <span className="quick-icon" aria-hidden="true"><MessageSquare size={17}/></span>
              <span><b>Start a chat</b><small>Ask the assistant</small></span>
              <span className="quick-arrow" aria-hidden="true">→</span>
            </button>
            <button className="quick-row" onClick={() => onNavigate('Agents')}>
              <span className="quick-icon" aria-hidden="true"><Bot size={17}/></span>
              <span><b>Manage agents</b><small>Instructions and models</small></span>
              <span className="quick-arrow" aria-hidden="true">→</span>
            </button>
            <button className="quick-row" onClick={() => onNavigate('Tasks')}>
              <span className="quick-icon" aria-hidden="true"><Workflow size={17}/></span>
              <span><b>Run a task</b><small>Execute and store results</small></span>
              <span className="quick-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
