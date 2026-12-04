import { useMemo, useState } from 'react';
import {
  Activity, Bot, Boxes, Check, ChevronDown, CircleHelp, Command, Cpu, Gauge,
  LayoutDashboard, Menu, MessageSquare, Plus, Search, Send, Settings, ShieldCheck,
  Sparkles, TerminalSquare, WandSparkles, Workflow, X, Zap
} from 'lucide-react';

type Page = 'Overview' | 'Chat' | 'Agents' | 'Plugins' | 'Tasks' | 'Usage' | 'Settings';
const nav: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Chat', icon: MessageSquare },
  { label: 'Agents', icon: Bot }, { label: 'Plugins', icon: Boxes },
  { label: 'Tasks', icon: Workflow }, { label: 'Usage', icon: Gauge },
  { label: 'Settings', icon: Settings }
];
const initialTasks = [
  { title: 'Explore the MF AI Hub workspace', status: 'Completed', detail: 'Project setup' },
  { title: 'Connect a GitHub repository', status: 'In progress', detail: 'Integrations' },
  { title: 'Prepare the first frontend release', status: 'Queued', detail: 'Development' }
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

export default function App() {
  const [page, setPage] = useState<Page>('Overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([{ role: 'assistant', text: 'Welcome to MF AI Hub. This is a frontend preview. AI services are not connected yet.' }]);
  const [agents, setAgents] = useState(agentList.map(a => ({ ...a, enabled: true })));
  const [plugins, setPlugins] = useState(pluginList.map(p => ({ ...p, installed: p.name === 'GitHub' })));
  const [tasks, setTasks] = useState(initialTasks);
  const [theme, setTheme] = useState('Dark');
  const filteredPlugins = useMemo(() => plugins.filter(p => p.name.toLowerCase().includes(query.toLowerCase())), [plugins, query]);

  function sendMessage() {
    if (!message.trim()) return;
    setMessages(m => [...m, { role: 'user', text: message.trim() }, { role: 'assistant', text: 'Demo response: the chat interface is working. Connect an approved AI provider in a future backend phase to enable real responses.' }]);
    setMessage('');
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
  return <div className="app-shell" data-theme={theme.toLowerCase()}>
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><b>MF AI Hub</b><small>UNIVERSAL WORKSPACE</small></div><button className="icon-btn close-nav" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.label} className={`nav-item ${page === item.label ? 'active' : ''}`} onClick={() => { setPage(item.label); setMobileNav(false); }}><item.icon size={18}/><span>{item.label}</span>{item.label === 'Chat' && <span className="nav-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="plan-card"><div className="plan-icon"><ShieldCheck size={17}/></div><div><b>Frontend preview</b><small>No AI provider connected</small></div></div><div className="profile"><div className="avatar">MF</div><div><b>My Workspace</b><small>Local demo mode</small></div><ChevronDown size={15}/></div></div>
    </aside>
    {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
    <main className="main-area">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu/></button><div className="crumb">Workspace <span>/</span> <b>{page}</b></div><div className="top-actions"><div className="search-box"><Search size={16}/><input placeholder="Search workspace..." value={query} onChange={e => setQuery(e.target.value)}/><kbd>/</kbd></div><button className="icon-btn" title="Help"><CircleHelp size={18}/></button><div className="avatar small">MF</div></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> YOUR AI WORKSPACE</div><h1>{page === 'Overview' ? 'Good to see you.' : page}</h1><p>{heading()}</p></div><button className="primary-btn" onClick={() => setPage('Chat')}><Plus size={17}/> New conversation</button></div>
        {page === 'Overview' && <><div className="welcome-banner"><div className="banner-copy"><div className="banner-pill"><WandSparkles size={13}/> WORKSPACE PREVIEW</div><h2>One hub. Many ways to think.</h2><p>Organize assistants, tools and tasks in one calm, focused workspace.</p><button className="banner-btn" onClick={() => setPage('Agents')}>Explore agents <span>→</span></button></div><div className="orb"><div className="orb-core"><Sparkles size={34}/></div><span className="orb-ring ring-one"/><span className="orb-ring ring-two"/></div></div>
          <div className="stat-grid"><Stat icon={Bot} label="Active agents" value="03" note="Demo configuration" tone="purple"/><Stat icon={Boxes} label="Available plugins" value="03" note="Mock integrations" tone="blue"/><Stat icon={Activity} label="Tasks this week" value="12" note="Sample activity" tone="green"/><Stat icon={Zap} label="AI connections" value="00" note="Not connected yet" tone="amber"/></div>
          <div className="section-grid"><section className="panel"><div className="panel-head"><div><h3>Recent tasks</h3><p>Your latest workspace activity</p></div><button className="text-btn" onClick={() => setPage('Tasks')}>View all <span>→</span></button></div><div className="task-list">{tasks.slice(0,3).map((t,i)=><div className="task-row" key={t.title}><div className={`task-check ${t.status === 'Completed' ? 'done' : ''}`}>{t.status === 'Completed' ? <Check size={14}/> : <span/>}</div><div className="task-info"><b>{t.title}</b><small>{t.detail}</small></div><Status value={t.status}/></div>)}</div></section><section className="panel"><div className="panel-head"><div><h3>Quick actions</h3><p>Pick up where you left off</p></div></div><div className="quick-actions"><Quick icon={MessageSquare} title="Start a chat" desc="Ask your assistant" onClick={() => setPage('Chat')}/><Quick icon={Bot} title="Manage agents" desc="View your AI team" onClick={() => setPage('Agents')}/><Quick icon={Boxes} title="Browse plugins" desc="Explore integrations" onClick={() => setPage('Plugins')}/></div></section></div>
        </>}
        {page === 'Chat' && <section className="chat-panel"><div className="chat-top"><div className="agent-avatar"><Sparkles/></div><div><b>MF Assistant</b><small><span className="live-dot"/> Demo mode · No provider connected</small></div><span className="demo-tag">PREVIEW</span></div><div className="chat-messages">{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><div className="message-avatar">{m.role === 'assistant' ? <Sparkles size={15}/> : 'MF'}</div><div className="bubble">{m.text}</div></div>)}</div><div className="chat-compose"><textarea value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }}} placeholder="Message MF Assistant..."/><button className="send-btn" onClick={sendMessage} aria-label="Send message"><Send size={17}/></button><small>Demo chat only · Enter to send</small></div></section>}
        {page === 'Agents' && <div className="card-grid">{agents.map(a=><article className="feature-card" key={a.name}><div className={`feature-icon ${a.color}`}><Bot/></div><div className="card-topline"><span className="category">{a.tag}</span><label className="switch"><input type="checkbox" checked={a.enabled} onChange={() => setAgents(list => list.map(x => x.name === a.name ? {...x, enabled: !x.enabled} : x))}/><span/></label></div><h3>{a.name}</h3><p>{a.desc}</p><div className="card-footer"><span className={a.enabled ? 'enabled' : 'disabled'}>{a.enabled ? 'Enabled · Demo' : 'Disabled'}</span><span className="muted">Details ↗</span></div></article>)}</div>}
        {page === 'Plugins' && <><div className="filter-row"><div><b>Plugin directory</b><small>Demo catalog · No external services connected</small></div><span className="result-count">{filteredPlugins.length} results</span></div><div className="card-grid">{filteredPlugins.map(p=><article className="feature-card" key={p.name}><div className="feature-icon blue"><Boxes/></div><span className="category">{p.category}</span><h3>{p.name}</h3><p>{p.desc}</p><button className={`outline-btn ${p.installed ? 'installed' : ''}`} onClick={() => setPlugins(list => list.map(x => x.name === p.name ? {...x, installed: !x.installed} : x))}>{p.installed ? '✓ Added to workspace' : 'Add plugin'}</button></article>)}</div></>}
        {page === 'Tasks' && <section className="panel"><div className="panel-head"><div><h3>Task board</h3><p>Sample tasks for the frontend phase</p></div><button className="primary-btn compact" onClick={() => setTasks(t => [{title:'New demo task',status:'Queued',detail:'Created locally'},...t])}><Plus size={15}/> Add task</button></div><div className="task-list">{tasks.map((t,i)=><div className="task-row" key={t.title}><div className="task-number">{String(i+1).padStart(2,'0')}</div><div className="task-info"><b>{t.title}</b><small>{t.detail}</small></div><Status value={t.status}/></div>)}</div></section>}
        {page === 'Usage' && <div className="section-grid"><section className="panel"><div className="panel-head"><div><h3>Workspace activity</h3><p>Illustrative data, not actual usage</p></div><span className="demo-tag">DEMO DATA</span></div><div className="usage-big">12 <small>sample tasks</small></div><div className="bars">{[35,62,48,82,55,72,43].map((v,i)=><div className="bar-wrap" key={i}><div className="bar" style={{height:v+'%'}}/><small>{['M','T','W','T','F','S','S'][i]}</small></div>)}</div></section><section className="panel"><h3>Connection status</h3><p className="muted">No AI provider is connected in this frontend-only phase.</p><div className="connection-row"><span className="status-dot off"/> AI providers <b>Not connected</b></div><div className="connection-row"><span className="status-dot on"/> Local demo storage <b>Available</b></div></section></div>}
        {page === 'Settings' && <section className="panel settings-panel"><div><h3>Appearance</h3><p>Choose the workspace theme.</p></div><div className="setting-row"><div><b>Theme</b><small>Applies to this preview</small></div><select value={theme} onChange={e => setTheme(e.target.value)}><option>Dark</option><option>Light</option></select></div><div className="setting-row"><div><b>Workspace language</b><small>Interface language preference</small></div><select defaultValue="English"><option>English</option><option>বাংলা</option></select></div><div className="setting-row"><div><b>About MF AI Hub</b><small>Frontend foundation · Version 0.1.0</small></div><span className="demo-tag">PREVIEW</span></div></section>}
        <footer className="footer"><span>MF AI Hub <b>·</b> Frontend foundation</span><span><span className="live-dot"/> Demo environment · Backend not connected</span></footer>
      </div>
    </main>
  </div>;
}
function Stat({icon:Icon,label,value,note,tone}:{icon:typeof Bot;label:string;value:string;note:string;tone:string}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={18}/></div><div className="stat-value">{value}</div><b>{label}</b><small>{note}</small></div>; }
function Status({value}:{value:string}) { return <span className={`status status-${value.toLowerCase().replace(' ','-')}`}>{value}</span>; }
function Quick({icon:Icon,title,desc,onClick}:{icon:typeof Bot;title:string;desc:string;onClick:()=>void}) { return <button className="quick-row" onClick={onClick}><span className="quick-icon"><Icon size={17}/></span><span><b>{title}</b><small>{desc}</small></span><span className="quick-arrow">→</span></button>; }