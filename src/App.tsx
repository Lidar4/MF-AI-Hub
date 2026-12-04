import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot, Boxes, CircleHelp, Gauge, LayoutDashboard, Loader2, LogOut,
  Menu, MessageSquare, Search, Settings, ShieldCheck, Sparkles, Workflow, X
} from 'lucide-react';
import { api, ApiError, type Capabilities, type User } from './lib/api';
import { AuthScreen } from './components/AuthScreen';
import { ChatPanel } from './components/ChatPanel';
import { AgentsPanel, PluginsPanel, TasksPanel, UsagePanel } from './components/WorkspacePanels';
import { SettingsPanel } from './components/SettingsPanel';
import { OverviewPanel } from './components/OverviewPanel';

type Page = 'Overview' | 'Chat' | 'Agents' | 'Plugins' | 'Tasks' | 'Usage' | 'Settings';
type Theme = 'Dark' | 'Light';

const nav: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Chat', icon: MessageSquare },
  { label: 'Agents', icon: Bot }, { label: 'Plugins', icon: Boxes },
  { label: 'Tasks', icon: Workflow }, { label: 'Usage', icon: Gauge },
  { label: 'Settings', icon: Settings }
];

function readStored(key: string, fallback: string): string {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function writeStored(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* preferences just do not persist */ }
}

type BootState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User; capabilities: Capabilities | null }
  | { status: 'offline'; message: string };

export default function App() {
  const [boot, setBoot] = useState<BootState>({ status: 'loading' });
  const [page, setPage] = useState<Page>('Overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState<Theme>(() => readStored('mf-theme', 'Dark') === 'Light' ? 'Light' : 'Dark');
  const [language, setLanguage] = useState(() => readStored('mf-language', 'English'));

  const searchRef = useRef<HTMLInputElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const loadSession = useCallback(async () => {
    try {
      const [{ user }, capabilities] = await Promise.all([
        api.me(),
        api.capabilities().catch(() => null)
      ]);
      setBoot(user ? { status: 'signed-in', user, capabilities } : { status: 'signed-out' });
    } catch (err) {
      // A network failure must not look like "signed out" — say what happened.
      setBoot({
        status: 'offline',
        message: err instanceof ApiError ? err.message : 'Cannot reach the MF AI Hub API server.'
      });
    }
  }, []);

  useEffect(() => { void loadSession(); }, [loadSession]);
  useEffect(() => { writeStored('mf-theme', theme); }, [theme]);
  useEffect(() => { writeStored('mf-language', language); }, [language]);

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
        if (mobileNav) { setMobileNav(false); menuButtonRef.current?.focus(); }
        else if (query) { setQuery(''); searchRef.current?.focus(); }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNav, query]);

  /** After successful auth, only refresh capabilities — never re-ask "who am I". */
  const refreshCapabilities = useCallback(async () => {
    try {
      const capabilities = await api.capabilities();
      setBoot(prev => (prev.status === 'signed-in' ? { ...prev, capabilities } : prev));
    } catch {
      /* capabilities are optional; the UI degrades to "not configured" */
    }
  }, []);

  async function signOut() {
    try { await api.logout(); } catch { /* clearing the cookie client-side is best effort */ }
    setBoot({ status: 'signed-out' });
    setPage('Overview');
  }

  if (boot.status === 'loading') {
    return (
      <div className="app-shell boot" data-theme={theme.toLowerCase()}>
        <Loader2 size={22} className="spin" aria-hidden="true"/>
        <p>Starting MF AI Hub…</p>
      </div>
    );
  }

  if (boot.status === 'offline') {
    return (
      <div className="app-shell boot" data-theme={theme.toLowerCase()}>
        <h1>API unreachable</h1>
        <p>{boot.message}</p>
        <p className="muted small">
          The frontend is served by the API server. Start it with <code>npm run start:server</code>,
          or run the Vite dev server with the <code>/api</code> proxy enabled.
        </p>
        <button className="primary-btn compact" onClick={() => void loadSession()}>Retry</button>
      </div>
    );
  }

  if (boot.status === 'signed-out') {
    return (
      <div data-theme={theme.toLowerCase()}>
        <AuthScreen onAuthenticated={user => {
          setBoot({ status: 'signed-in', user, capabilities: null });
          void refreshCapabilities();
        }} />
      </div>
    );
  }

  const { user, capabilities } = boot;
  const anyProvider = Boolean(capabilities?.providers.some(p => p.configured));

  return (
    <div className="app-shell" data-theme={theme.toLowerCase()}>
      <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Sparkles size={19} aria-hidden="true"/></div>
          <div><b>MF AI Hub</b><small>UNIVERSAL WORKSPACE</small></div>
          <button className="icon-btn close-nav" onClick={() => setMobileNav(false)} aria-label="Close menu">
            <X size={18} aria-hidden="true"/>
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {nav.map(item => (
            <button
              key={item.label}
              className={`nav-item ${page === item.label ? 'active' : ''}`}
              aria-current={page === item.label ? 'page' : undefined}
              onClick={() => { setPage(item.label); setMobileNav(false); }}
            >
              <item.icon size={18} aria-hidden="true"/>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="plan-card">
            <div className="plan-icon"><ShieldCheck size={17} aria-hidden="true"/></div>
            <div>
              <b>{anyProvider ? 'AI connected' : 'No AI provider'}</b>
              <small>{anyProvider ? 'Server-side keys configured' : 'Set a key to enable chat'}</small>
            </div>
          </div>
          <div className="profile">
            <div className="avatar" aria-hidden="true">{user.displayName.slice(0, 2).toUpperCase()}</div>
            <div><b>{user.displayName}</b><small>{user.email}</small></div>
          </div>
        </div>
      </aside>

      {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}

      <main className="main-area">
        <header className="topbar">
          <button ref={menuButtonRef} className="icon-btn mobile-menu" onClick={() => setMobileNav(true)}
            aria-label="Open menu" aria-expanded={mobileNav}>
            <Menu aria-hidden="true"/>
          </button>
          <div className="crumb">Workspace <span aria-hidden="true">/</span> <b>{page}</b></div>
          <div className="top-actions">
            <div className="search-box">
              <Search size={16} aria-hidden="true"/>
              <input
                ref={searchRef}
                aria-label="Search"
                placeholder="Search this page..."
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
              <kbd aria-hidden="true">/</kbd>
            </div>
            <button className="icon-btn" title="Help" aria-label="Help" onClick={() => setPage('Settings')}>
              <CircleHelp size={18} aria-hidden="true"/>
            </button>
            <button className="icon-btn" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}>
              <LogOut size={18} aria-hidden="true"/>
            </button>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="live-dot" aria-hidden="true"/> {anyProvider ? 'AI CONNECTED' : 'SETUP REQUIRED'}</div>
              <h1>{page === 'Overview' ? `Hello, ${user.displayName}.` : page}</h1>
            </div>
            <button className="primary-btn" onClick={() => setPage('Chat')}>
              <MessageSquare size={17} aria-hidden="true"/> Open chat
            </button>
          </div>

          {page === 'Overview' && <OverviewPanel capabilities={capabilities} query={query} onNavigate={setPage}/>}
          {page === 'Chat' && <ChatPanel capabilities={capabilities}/>}
          {page === 'Agents' && <AgentsPanel capabilities={capabilities}/>}
          {page === 'Plugins' && <PluginsPanel capabilities={capabilities}/>}
          {page === 'Tasks' && <TasksPanel/>}
          {page === 'Usage' && <UsagePanel/>}
          {page === 'Settings' && (
            <SettingsPanel
              user={user}
              capabilities={capabilities}
              theme={theme}
              language={language}
              onThemeChange={setTheme}
              onLanguageChange={setLanguage}
              onUserChange={updated => setBoot({ status: 'signed-in', user: updated, capabilities })}
            />
          )}

          <footer className="footer">
            <span>MF AI Hub <b>·</b> v0.2.0</span>
            <span><span className="live-dot" aria-hidden="true"/> {anyProvider ? 'AI provider connected' : 'No AI provider configured'}</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
