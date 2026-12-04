import { useCallback, useEffect, useState } from 'react';
import {
  Bot, Boxes, Check, Loader2, Play, Plus, RefreshCw, Trash2, AlertTriangle, ShieldCheck, X
} from 'lucide-react';
import { api, ApiError, type Agent, type Capabilities, type Plugin, type Task, type UsageSummary } from '../lib/api';

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback;

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <section className="panel empty-state"><h3>{title}</h3>{children}</section>;
}

/* --------------------------------- Agents -------------------------------- */

export function AgentsPanel({ capabilities }: { capabilities: Capabilities | null }) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [temperature, setTemperature] = useState(0.7);

  const load = useCallback(async () => {
    try {
      const { agents: list } = await api.agents();
      setAgents(list);
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Could not load agents'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createAgent({ name, instructions, temperature });
      setName(''); setInstructions(''); setCreating(false);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not create the agent'));
    }
  }

  async function toggle(agent: Agent) {
    try {
      await api.updateAgent(agent.id, { enabled: !agent.enabled });
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not update the agent'));
    }
  }

  async function remove(agent: Agent) {
    if (!confirm(`Delete “${agent.name}”? This cannot be undone.`)) return;
    try {
      await api.deleteAgent(agent.id);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not delete the agent'));
    }
  }

  if (loading) return <div className="panel placeholder"><Loader2 className="spin" aria-hidden="true"/> Loading agents…</div>;

  return (
    <div>
      <div className="toolbar">
        <div>
          <b>Your agents</b>
          <small>Saved to the server and used when running tasks.</small>
        </div>
        <button className="primary-btn compact" onClick={() => setCreating(v => !v)}>
          {creating ? <X size={15} aria-hidden="true"/> : <Plus size={15} aria-hidden="true"/>}
          {creating ? 'Cancel' : 'New agent'}
        </button>
      </div>

      {error && <div className="alert error" role="alert"><AlertTriangle size={15} aria-hidden="true"/><span>{error}</span></div>}

      {creating && (
        <form className="panel form-panel" onSubmit={create}>
          <label className="field">
            <span>Name</span>
            <input required value={name} onChange={e => setName(e.target.value)} maxLength={80}/>
          </label>
          <label className="field">
            <span>Instructions</span>
            <textarea rows={4} value={instructions} onChange={e => setInstructions(e.target.value)} maxLength={4000}
              placeholder="How should this agent behave?"/>
          </label>
          <label className="field">
            <span>Temperature: {temperature.toFixed(1)}</span>
            <input type="range" min={0} max={2} step={0.1} value={temperature}
              onChange={e => setTemperature(Number(e.target.value))}/>
          </label>
          <button className="primary-btn compact" type="submit" disabled={!name.trim()}>
            <Check size={15} aria-hidden="true"/> Create agent
          </button>
        </form>
      )}

      {agents.length === 0 && !creating && (
        <Empty title="No agents yet">
          <p>Create an agent with its own instructions and temperature, then run tasks with it.</p>
        </Empty>
      )}

      <div className="card-grid">
        {agents.map(a => (
          <article className="feature-card" key={a.id}>
            <div className="feature-icon purple" aria-hidden="true"><Bot/></div>
            <div className="card-topline">
              <span className="category">{a.model.split(':')[0]}</span>
              <button
                className={`switch ${a.enabled ? 'on' : ''}`}
                role="switch"
                aria-checked={Boolean(a.enabled)}
                aria-label={`Enable ${a.name}`}
                onClick={() => void toggle(a)}
              ><span aria-hidden="true"/></button>
            </div>
            <h3>{a.name}</h3>
            <p>{a.instructions || 'No instructions set.'}</p>
            <div className="card-footer">
              <span className={a.enabled ? 'enabled' : 'disabled'}>{a.enabled ? 'Enabled' : 'Disabled'}</span>
              <button className="link-btn danger" onClick={() => void remove(a)} aria-label={`Delete ${a.name}`}>
                <Trash2 size={13} aria-hidden="true"/> Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {capabilities && capabilities.providers.every(p => !p.configured) && (
        <p className="note">Agents are saved, but running tasks needs a configured provider key on the server.</p>
      )}
    </div>
  );
}

/* --------------------------------- Tasks --------------------------------- */

const statusClass = (status: Task['status']) => `status status-${status}`;

export function TasksPanel() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [agentId, setAgentId] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [{ tasks: list }, { agents: agentList }] = await Promise.all([api.tasks(), api.agents()]);
      setTasks(list);
      setAgents(agentList);
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Could not load tasks'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createTask({ title, prompt, agentId: agentId || undefined });
      setTitle(''); setPrompt('');
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not create the task'));
    }
  }

  async function run(task: Task) {
    setRunningId(task.id);
    setError(null);
    try {
      await api.runTask(task.id);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not run the task'));
    } finally {
      setRunningId(null);
    }
  }

  async function remove(task: Task) {
    if (!confirm(`Delete “${task.title}”?`)) return;
    try {
      await api.deleteTask(task.id);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not delete the task'));
    }
  }

  if (loading) return <div className="panel placeholder"><Loader2 className="spin" aria-hidden="true"/> Loading tasks…</div>;

  return (
    <div>
      <form className="panel form-panel" onSubmit={create}>
        <div className="form-row">
          <label className="field">
            <span>Task title</span>
            <input required value={title} onChange={e => setTitle(e.target.value)} maxLength={120}/>
          </label>
          <label className="field">
            <span>Agent</span>
            <select value={agentId} onChange={e => setAgentId(e.target.value)}>
              <option value="">Default assistant</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Prompt</span>
          <textarea required rows={3} value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={4000}/>
        </label>
        <button className="primary-btn compact" type="submit" disabled={!title.trim() || !prompt.trim()}>
          <Plus size={15} aria-hidden="true"/> Create task
        </button>
      </form>

      {error && <div className="alert error" role="alert"><AlertTriangle size={15} aria-hidden="true"/><span>{error}</span></div>}

      {tasks.length === 0
        ? <Empty title="No tasks yet"><p>Create a task above, then run it. Results and errors are stored.</p></Empty>
        : (
          <section className="panel" aria-labelledby="task-board-title">
            <div className="panel-head">
              <div><h3 id="task-board-title">Task board</h3><p>Persisted on the server</p></div>
              <button className="text-btn" onClick={() => void load()}><RefreshCw size={13} aria-hidden="true"/> Refresh</button>
            </div>
            <div className="task-list">
              {tasks.map(t => (
                <div className="task-row wrap" key={t.id}>
                  <div className="task-info">
                    <b>{t.title}</b>
                    <small>{t.prompt}</small>
                    {t.result && <pre className="task-result">{t.result}</pre>}
                    {t.error && <pre className="task-result error">{t.error}</pre>}
                  </div>
                  <span className={statusClass(t.status)}>{t.status}</span>
                  <div className="row-actions">
                    <button className="icon-btn" onClick={() => void run(t)} disabled={runningId === t.id}
                      aria-label={`Run ${t.title}`}>
                      {runningId === t.id ? <Loader2 size={15} className="spin" aria-hidden="true"/> : <Play size={15} aria-hidden="true"/>}
                    </button>
                    <button className="icon-btn danger" onClick={() => void remove(t)} aria-label={`Delete ${t.title}`}>
                      <Trash2 size={15} aria-hidden="true"/>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
    </div>
  );
}

/* -------------------------------- Plugins -------------------------------- */

const EXAMPLE_MANIFEST = {
  name: 'text-tools',
  version: '1.0.0',
  description: 'Text statistics for agent tool calls',
  permissions: ['workspace.read'],
  tools: [{
    name: 'text_stats',
    description: 'Count characters, words and lines',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }
  }]
};

export function PluginsPanel({ capabilities }: { capabilities: Capabilities | null }) {
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const [manifestText, setManifestText] = useState(() => JSON.stringify(EXAMPLE_MANIFEST, null, 2));

  const load = useCallback(async () => {
    try {
      const { plugins: list } = await api.plugins();
      setPlugins(list);
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Could not load plugins'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function install(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(manifestText);
    } catch {
      setError('The manifest is not valid JSON.');
      return;
    }
    try {
      await api.installPlugin(parsed);
      setInstalling(false);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not install the plugin'));
    }
  }

  async function toggle(plugin: Plugin) {
    setError(null);
    try {
      await api.updatePlugin(plugin.id, { enabled: !plugin.enabled });
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not update the plugin'));
    }
  }

  async function remove(plugin: Plugin) {
    if (!confirm(`Uninstall “${plugin.name}”?`)) return;
    try {
      await api.uninstallPlugin(plugin.id);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not uninstall the plugin'));
    }
  }

  if (loading) return <div className="panel placeholder"><Loader2 className="spin" aria-hidden="true"/> Loading plugins…</div>;

  return (
    <div>
      <div className="toolbar">
        <div>
          <b>Installed plugins</b>
          <small>Manifests are validated; tools run inside the server sandbox.</small>
        </div>
        <button className="primary-btn compact" onClick={() => setInstalling(v => !v)}>
          {installing ? <X size={15} aria-hidden="true"/> : <Plus size={15} aria-hidden="true"/>}
          {installing ? 'Cancel' : 'Install plugin'}
        </button>
      </div>

      {error && <div className="alert error" role="alert"><AlertTriangle size={15} aria-hidden="true"/><span>{error}</span></div>}

      {installing && (
        <form className="panel form-panel" onSubmit={install}>
          <label className="field">
            <span>Plugin manifest (JSON)</span>
            <textarea rows={12} className="mono" value={manifestText} onChange={e => setManifestText(e.target.value)}/>
          </label>
          <p className="note">
            Declared tools must match a server implementation. Available:
            {' '}{capabilities?.plugins.toolImplementations.join(', ') || 'none'}.
          </p>
          <button className="primary-btn compact" type="submit">Validate &amp; install</button>
        </form>
      )}

      {plugins.length === 0 && !installing && (
        <Empty title="No plugins installed">
          <p>Install a manifest to enable tool calling for agents. Plugins declaring network access cannot be enabled, because this runtime cannot sandbox them.</p>
        </Empty>
      )}

      <div className="card-grid">
        {plugins.map(p => (
          <article className="feature-card" key={p.id}>
            <div className="feature-icon blue" aria-hidden="true"><Boxes/></div>
            <div className="card-topline">
              <span className="category">v{p.version}</span>
              <button
                className={`switch ${p.enabled ? 'on' : ''}`}
                role="switch"
                aria-checked={p.enabled}
                aria-label={`Enable ${p.name}`}
                onClick={() => void toggle(p)}
              ><span aria-hidden="true"/></button>
            </div>
            <h3>{p.name}</h3>
            <p>{p.manifest.description}</p>
            <div className="card-footer">
              <span className={p.enabled ? 'enabled' : 'disabled'}>
                {p.manifest.permissions.length > 0 ? p.manifest.permissions.join(', ') : 'no permissions'}
              </span>
              <button className="link-btn danger" onClick={() => void remove(p)} aria-label={`Uninstall ${p.name}`}>
                <Trash2 size={13} aria-hidden="true"/> Remove
              </button>
            </div>
          </article>
        ))}
      </div>
      <p className="note"><ShieldCheck size={13} aria-hidden="true"/> Plugins never receive provider keys or network access.</p>
    </div>
  );
}

/* --------------------------------- Usage --------------------------------- */

export function UsagePanel() {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSummary(await api.usage());
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Could not load usage'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <div className="panel placeholder"><Loader2 className="spin" aria-hidden="true"/> Loading usage…</div>;
  if (error) return <div className="alert error" role="alert"><AlertTriangle size={15} aria-hidden="true"/><span>{error}</span></div>;
  if (!summary) return null;

  const { totals, byProvider, recent } = summary;

  return (
    <div className="section-grid">
      <section className="panel" aria-labelledby="usage-totals">
        <div className="panel-head"><div><h3 id="usage-totals">Recorded usage</h3><p>From actual provider responses</p></div></div>
        <div className="stat-grid three">
          <div className="stat-card"><div className="stat-value">{totals.requests}</div><b>Requests</b><small>chat + tasks</small></div>
          <div className="stat-card"><div className="stat-value">{totals.tokens}</div><b>Tokens</b><small>as reported upstream</small></div>
          <div className="stat-card"><div className="stat-value">{totals.errors}</div><b>Errors</b><small>failed calls</small></div>
        </div>

        {byProvider.length > 0 && (
          <table className="data-table">
            <caption className="sr-only">Usage by provider and model</caption>
            <thead><tr><th scope="col">Provider</th><th scope="col">Model</th><th scope="col">Requests</th><th scope="col">Tokens</th></tr></thead>
            <tbody>
              {byProvider.map(row => (
                <tr key={`${row.provider}-${row.model}`}>
                  <td>{row.provider}</td><td>{row.model}</td><td>{row.requests}</td><td>{row.tokens}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel" aria-labelledby="usage-recent">
        <div className="panel-head"><div><h3 id="usage-recent">Recent events</h3><p>Newest first</p></div></div>
        {recent.length === 0
          ? <p className="muted small">No AI calls recorded yet. This list stays empty until a provider is configured and used.</p>
          : (
            <ul className="event-list">
              {recent.map(e => (
                <li key={e.id}>
                  <span className={`status-dot ${e.ok ? 'on' : 'off'}`} aria-hidden="true"/>
                  <span>{e.kind}</span>
                  <span className="muted">{e.provider} · {e.model}</span>
                  <b>{e.ok ? `${e.total_tokens} tok` : (e.error_code ?? 'error')}</b>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
