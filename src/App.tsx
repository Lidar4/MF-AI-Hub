import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, Bot, Boxes, Check, CircleHelp, Gauge, LayoutDashboard, Menu,
  MessageSquare, Plus, Search, Send, Settings, ShieldCheck, Sparkles,
  WandSparkles, Workflow, X, Zap
} from 'lucide-react';

type Page = 'Overview' | 'Chat' | 'Agents' | 'Plugins' | 'Tasks' | 'Usage' | 'Settings';
type Theme = 'Dark' | 'Light';
type Task = { id: string; title: string; status: string; detail: string };
type Message = { id: string; role: 'user' | 'assistant'; text: string };

const nav: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Chat', icon: MessageSquare },
  { label: 'Agents', icon: Bot }, { label: 'Plugins', icon: Boxes },
  { label: 'Tasks', icon: Workflow }, { label: 'Usage', icon: Gauge },
  { label: 'Settings', icon: Settings }
];
const initialTasks: Task[] = [
  { id: 't1', title: 'Explore the MF AI Hub workspace', status: 'Completed', detail: 'Project setup' },
  { id: 't2', title: 'Connect a GitHub repository', status: 'In progress', detail: 'Integrations' },
  { id: 't3', title: 'Prepare the first frontend release', status: 'Queued', detail: 'Development' }
];
const agentList = [
  { name: 'Project Planner', desc: 'Breaks large goals into clear, trackable steps.', tag: 'Planning', color: 'violet' },
  { name: 'Code Assistant', desc: 'Helps inspect, write and review application code.', tag: 'Development', color: 'blue' },
  { name: 'Research Assistant', desc: 'Organizes research and summarizes useful findings.', tag: 'Research', color: 'mint' }
];
const pluginList = [
  { name: 'GitHub', desc: 'Repositories, branches and pull requests.', category: 'Development' },
  { name: 'Local Models', desc: 'A future connection point for locally hosted models.', category: 'AI Runtime' },
  { name: 'Automation', desc: 'A future home for scheduled workflows.', category: 'Productivity' }
];

let idCounter = 0;
/** Stable, collision-free ids so repeated items never produce duplicate React keys. */
const nextId = (prefix: string) => `${prefix}-${++idCounter}`;

/** Read a small preference. Storage can be unavailable (private mode, SSR, quota), so never throw. */
function readStored(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Persist a small preference, ignoring environments where storage is blocked. */
function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* preferences simply do not persist; the UI stays usable */
  }
}

export default function App() {
  const [page, setPage] = useState<Page>('Overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { id: 'm-welcome', role: 'assistant', text: 'Welcome to MF AI Hub. This is a frontend preview. AI services are not connected yet.' }
  ]);
  const [agents, setAgents] = useState(agentList.map(a => ({ ...a, enabled: true, detail: false })));
  const [plugins, setPlugins] = useState(pluginList.map(p => ({ ...p, installed: p.name === 'GitHub' })));
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [theme, setTheme] = useState<Theme>(() => readStored('mf-theme', 'Dark') === 'Light' ? 'Light' : 'Dark');
  const [language, setLanguage] = useState<string>(() => readStored('mf-language', 'English'));

  const searchRef = useRef<HTMLInputElement>(null);
  const chatLogRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const term = query.trim().toLowerCase();
  const matches = (...fields: string[]) =>
    !term || fields.some(f => f.toLowerCase().includes(term));

  const filteredPlugins = useMemo(
    () => plugins.filter(p => matches(p.name, p.desc, p.category)),
    [plugins, term]
  );
  const filteredAgents = useMemo(
    () => agents.filter(a => matches(a.name, a.desc, a.tag)),
    [agents, term]
  );
  const filteredTasks = useMemo(
    () => tasks.filter(t => matches(t.title, t.detail, t.status)),
    [tasks, term]
  );
  const filteredMessages = useMemo(
    () => messages.filter(m => matches(m.text)),
    [messages, term]
  );

  const activeAgents = agents.filter(a => a.enabled).length;
  const installedPlugins = plugins.filter(p => p.installed).length;
  const completedTasks = tasks.filter(t => t.status === 'Completed').length;

  function sendMessage() {
    const text = message.trim();
    if (!text) return;
    setMessages(m => [...m,
      { id: nextId('msg'), role: 'user', text },
      {
        id: nextId('msg'),
        role: 'assistant',
        text: 'Demo response: the chat interface is working. Connect an approved AI provider in a future backend phase to enable real responses.'
      }
    ]);
    setMessage('');
  }

  function addTask() {
    const count = tasks.length + 1;
    setTasks(t => [
      { id: nextId('task'), title: `New demo task ${count}`, status: 'Queued', detail: 'Created locally' },
      ...t
    ]);
  }

  function toggleTask(id: string) {
    setTasks(list => list.map(t =>
      t.id === id ? { ...t, status: t.status === 'Completed' ? 'Queued' : 'Completed' } : t
    ));
  }

  function heading() {
    const descriptions: Record<Page, string> = {
      Overview: 'Your unified workspace for AI-powered work.',
      Chat: 'A single place to work with your AI assistants.',
      Agents: 'Manage specialized assistants for different tasks.',
      Plugins: 'Explore integrations and extend your workspace.',
      Tasks: 'Track work from idea to completion.',
      Usage: 'A preview of activity and resource monitoring.',
      Settings: 'Control your workspace preferences.'
    };
    return descriptions[page];
  }

  /* "/" focuses workspace search from anywhere except while typing. */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' || target.isContentEditable
      );
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === 'Escape') {
        if (mobileNav) {
          setMobileNav(false);
          menuButtonRef.current?.focus();
        } else if (term) {
          setQuery('');
          searchRef.current?.focus();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNav, term]);

  /* Keep the newest chat message visible. */
  useEffect(() => {
    if (page !== 'Chat') return;
    const log = chatLogRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, page]);

  /* Preferences survive a reload, so the Settings controls do something durable. */
  useEffect(() => { writeStored('mf-theme', theme); }, [theme]);
  useEffect(() => { writeStored('mf-language', language); }, [language]);

  const searchHint = term
    ? 'Search filters the agents, plugins, tasks and chat messages on the current page. Press Escape to clear.'
    : 'Search workspace. Press / to focus this field.';

  return <div className="app-shell" data-theme={theme.toLowerCase()}>
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><b>MF AI Hub</b><small>UNIVERSAL WORKSPACE</small></div><button className="icon-btn close-nav" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav aria-label="Main navigation">{nav.map(item => <button key={item.label} className={`nav-item ${page === item.label ? 'active' : ''}`} aria-current={page === item.label ? 'page' : undefined} onClick={() => { setPage(item.label); setMobileNav(false); }}><item.icon size={18} aria-hidden="true"/><span>{item.label}</span>{item.label === 'Chat' && <span className="nav-dot" aria-hidden="true"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="plan-card"><div className="plan-icon"><ShieldCheck size={17}/></div><div><b>Frontend preview</b><small>No AI provider connected</small></div></div><div className="profile"><div className="avatar" aria-hidden="true">MF</div><div><b>My Workspace</b><small>Local demo mode</small></div></div></div>
    </aside>
    {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
    <main className="main-area">
      <header className="topbar"><button ref={menuButtonRef} className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu" aria-expanded={mobileNav} aria-controls="workspace-nav"><Menu aria-hidden="true"/></button><div className="crumb">Workspace <span aria-hidden="true">/</span> <b>{page}</b></div><div className="top-actions"><div className="search-box"><Search size={16} aria-hidden="true"/><input ref={searchRef} aria-label="Search workspace" title={searchHint} placeholder="Search workspace..." value={query} onChange={e => setQuery(e.target.value)}/><kbd aria-hidden="true">/</kbd></div><button className="icon-btn" title="Help" aria-label="Help" onClick={() => setPage('Settings')}><CircleHelp size={18} aria-hidden="true"/></button><div className="avatar small" aria-hidden="true">MF</div></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="live-dot" aria-hidden="true"/> YOUR AI WORKSPACE</div><h1>{page === 'Overview' ? 'Good to see you.' : page}</h1><p>{heading()}</p></div><button className="primary-btn" onClick={() => setPage('Chat')}><Plus size={17} aria-hidden="true"/> New conversation</button></div>
        {term && <p className="filter-note" role="status">Showing results for “{query}” on {page}. Press Escape to clear.</p>}

        {page === 'Overview' && <><div className="welcome-banner"><div className="banner-copy"><div className="banner-pill"><WandSparkles size={13} aria-hidden="true"/> WORKSPACE PREVIEW</div><h2>One hub. Many ways to think.</h2><p>Organize assistants, tools and tasks in one calm, focused workspace.</p><button className="banner-btn" onClick={() => setPage('Agents')}>Explore agents <span aria-hidden="true">→</span></button></div><div className="orb" aria-hidden="true"><div className="orb-core"><Sparkles size={34}/></div><span className="orb-ring ring-one"/><span className="orb-ring ring-two"/></div></div>
          <div className="stat-grid">
            <Stat icon={Bot} label="Active agents" value={String(activeAgents).padStart(2, '0')} note={`${agents.length} configured`} tone="purple"/>
            <Stat icon={Boxes} label="Available plugins" value={String(plugins.length).padStart(2, '0')} note={`${installedPlugins} added`} tone="blue"/>
            <Stat icon={Activity} label="Tasks in board" value={String(tasks.length).padStart(2, '0')} note={`${completedTasks} completed`} tone="green"/>
            <Stat icon={Zap} label="AI connections" value="00" note="Not connected yet" tone="amber"/>
          </div>
          <div className="section-grid">
            <section className="panel" aria-labelledby="recent-tasks-title"><div className="panel-head"><div><h3 id="recent-tasks-title">Recent tasks</h3><p>Your latest workspace activity</p></div><button className="text-btn" onClick={() => setPage('Tasks')}>View all <span aria-hidden="true">→</span></button></div><div className="task-list">{filteredTasks.slice(0, 3).map(t => <div className="task-row" key={t.id}><button className={`task-check ${t.status === 'Completed' ? 'done' : ''}`} onClick={() => toggleTask(t.id)} aria-pressed={t.status === 'Completed'} aria-label={`Mark “${t.title}” as ${t.status === 'Completed' ? 'not completed' : 'completed'}`}>{t.status === 'Completed' ? <Check size={14} aria-hidden="true"/> : <span aria-hidden="true"/>}</button><div className="task-info"><b>{t.title}</b><small>{t.detail}</small></div><Status value={t.status}/></div>)}</div></section>
            <section className="panel" aria-labelledby="quick-actions-title"><div className="panel-head"><div><h3 id="quick-actions-title">Quick actions</h3><p>Pick up where you left off</p></div></div><div className="quick-actions"><Quick icon={MessageSquare} title="Start a chat" desc="Ask your assistant" onClick={() => setPage('Chat')}/><Quick icon={Bot} title="Manage agents" desc="View your AI team" onClick={() => setPage('Agents')}/><Quick icon={Boxes} title="Browse plugins" desc="Explore integrations" onClick={() => setPage('Plugins')}/></div></section>
          </div>
        </>}

        {page === 'Chat' && <section className="chat-panel" aria-labelledby="chat-title"><div className="chat-top"><div className="agent-avatar" aria-hidden="true"><Sparkles/></div><div><b id="chat-title">MF Assistant</b><small><span className="live-dot" aria-hidden="true"/> Demo mode · No provider connected</small></div><span className="demo-tag">PREVIEW</span></div><div className="chat-messages" ref={chatLogRef} role="log" aria-live="polite" aria-relevant="additions text"><span className="sr-only">Conversation with MF Assistant</span>{filteredMessages.map(m => <div className={`message ${m.role}`} key={m.id}><div className="message-avatar" aria-hidden="true">{m.role === 'assistant' ? <Sparkles size={15}/> : 'MF'}</div><div className="bubble">{m.text}</div></div>)}</div><div className="chat-compose"><textarea aria-label="Message MF Assistant" value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }}} placeholder="Message MF Assistant..."/><button className="send-btn" onClick={sendMessage} aria-label="Send message"><Send size={17} aria-hidden="true"/></button><small>Demo chat only · Enter to send</small></div></section>}

        {page === 'Agents' && <div className="card-grid">{filteredAgents.map(a => <article className="feature-card" key={a.name}><div className={`feature-icon ${a.color}`} aria-hidden="true"><Bot/></div><div className="card-topline"><span className="category">{a.tag}</span><label className="switch"><input type="checkbox" aria-label={`Enable ${a.name}`} checked={a.enabled} onChange={() => setAgents(list => list.map(x => x.name === a.name ? {...x, enabled: !x.enabled} : x))}/><span aria-hidden="true"/></label></div><h3>{a.name}</h3><p>{a.desc}</p><div className="card-footer"><span className={a.enabled ? 'enabled' : 'disabled'}>{a.enabled ? 'Enabled · Demo' : 'Disabled'}</span><button className="link-btn" aria-expanded={a.detail} onClick={() => setAgents(list => list.map(x => x.name === a.name ? {...x, detail: !x.detail} : x))}>Details <span aria-hidden="true">{a.detail ? '▾' : '↗'}</span></button></div>{a.detail && <p className="card-detail">Demo profile: “{a.name}” focuses on {a.tag.toLowerCase()} tasks. Connect a backend provider in a later phase to run it for real.</p>}</article>)}</div>}

        {page === 'Plugins' && <><div className="filter-row"><div><b>Plugin directory</b><small>Demo catalog · No external services connected</small></div><span className="result-count">{filteredPlugins.length} results</span></div><div className="card-grid">{filteredPlugins.map(p => <article className="feature-card" key={p.name}><div className="feature-icon blue" aria-hidden="true"><Boxes/></div><span className="category">{p.category}</span><h3>{p.name}</h3><p>{p.desc}</p><button className={`outline-btn ${p.installed ? 'installed' : ''}`} aria-pressed={p.installed} onClick={() => setPlugins(list => list.map(x => x.name === p.name ? {...x, installed: !x.installed} : x))}>{p.installed ? '✓ Added to workspace' : 'Add plugin'}</button></article>)}</div></>}

        {page === 'Tasks' && <section className="panel" aria-labelledby="task-board-title"><div className="panel-head"><div><h3 id="task-board-title">Task board</h3><p>Sample tasks for the frontend phase</p></div><button className="primary-btn compact" onClick={addTask}><Plus size={15} aria-hidden="true"/> Add task</button></div><div className="task-list">{filteredTasks.map((t, i) => <div className="task-row" key={t.id}><div className="task-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</div><button className={`task-check ${t.status === 'Completed' ? 'done' : ''}`} onClick={() => toggleTask(t.id)} aria-pressed={t.status === 'Completed'} aria-label={`Mark “${t.title}” as ${t.status === 'Completed' ? 'not completed' : 'completed'}`}>{t.status === 'Completed' ? <Check size={14} aria-hidden="true"/> : <span aria-hidden="true"/>}</button><div className="task-info"><b>{t.title}</b><small>{t.detail}</small></div><Status value={t.status}/></div>)}</div></section>}

        {page === 'Usage' && <div className="section-grid"><section className="panel" aria-labelledby="activity-title"><div className="panel-head"><div><h3 id="activity-title">Workspace activity</h3><p>Illustrative data, not actual usage</p></div><span className="demo-tag">DEMO DATA</span></div><div className="usage-big">{tasks.length} <small>tasks in board</small></div><div className="bars" role="img" aria-label="Illustrative weekly activity chart">{ [35,62,48,82,55,72,43].map((v, i) => <div className="bar-wrap" key={i}><div className="bar" style={{height:v+'%'}}/><small>{['M','T','W','T','F','S','S'][i]}</small></div>) }</div></section><section className="panel" aria-labelledby="connection-title"><h3 id="connection-title">Connection status</h3><p className="muted">No AI provider is connected in this frontend-only phase.</p><div className="connection-row"><span className="status-dot off" aria-hidden="true"/> AI providers <b>Not connected</b></div><div className="connection-row"><span className="status-dot on" aria-hidden="true"/> Local demo storage <b>Available</b></div></section></div>}

        {page === 'Settings' && <section className="panel settings-panel"><div><h3>Appearance</h3><p>Choose the workspace theme.</p></div><div className="setting-row"><div><b id="theme-label">Theme</b><small>Applies to this preview</small></div><select aria-labelledby="theme-label" value={theme} onChange={e => setTheme(e.target.value as Theme)}><option>Dark</option><option>Light</option></select></div><div className="setting-row"><div><b id="language-label">Workspace language</b><small>Interface language preference</small></div><select aria-labelledby="language-label" value={language} onChange={e => setLanguage(e.target.value)}><option>English</option><option>বাংলা</option></select></div><div className="setting-row"><div><b>About MF AI Hub</b><small>Frontend foundation · Version 0.1.0</small></div><span className="demo-tag">PREVIEW</span></div>{language !== 'English' && <p className="settings-note" role="status">Language preference saved on this device as “{language}”. Translated interface strings ship in a later phase, so the interface stays in English for now.</p>}</section>}

        <footer className="footer"><span>MF AI Hub <b>·</b> Frontend foundation</span><span><span className="live-dot" aria-hidden="true"/> Demo environment · Backend not connected</span></footer>
      </div>
    </main>
  </div>;
}
function Stat({icon:Icon,label,value,note,tone}:{icon:typeof Bot;label:string;value:string;note:string;tone:string}) { return <div className="stat-card"><div className={`stat-icon ${tone}`} aria-hidden="true"><Icon size={18}/></div><div className="stat-value">{value}</div><b>{label}</b><small>{note}</small></div>; }
function Status({value}:{value:string}) { return <span className={`status status-${value.toLowerCase().replace(' ','-')}`}>{value}</span>; }
function Quick({icon:Icon,title,desc,onClick}:{icon:typeof Bot;title:string;desc:string;onClick:()=>void}) { return <button className="quick-row" onClick={onClick}><span className="quick-icon" aria-hidden="true"><Icon size={17}/></span><span><b>{title}</b><small>{desc}</small></span><span className="quick-arrow" aria-hidden="true">→</span></button>; }
