import { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Github, Loader2, XCircle } from 'lucide-react';
import { api, ApiError, type Capabilities, type User } from '../lib/api';

type Props = {
  user: User;
  capabilities: Capabilities | null;
  theme: string;
  language: string;
  onThemeChange: (theme: 'Dark' | 'Light') => void;
  onLanguageChange: (language: string) => void;
  onUserChange: (user: User) => void;
};

/** Settings reflects real server state: which keys exist, which aren't configured. */
export function SettingsPanel({
  user, capabilities, theme, language, onThemeChange, onLanguageChange, onUserChange
}: Props) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function saveAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const body: { displayName?: string; currentPassword?: string; password?: string } = {};
      if (displayName.trim() && displayName !== user.displayName) body.displayName = displayName.trim();
      if (newPassword) { body.currentPassword = currentPassword; body.password = newPassword; }
      if (Object.keys(body).length === 0) {
        setNotice({ kind: 'ok', text: 'Nothing to save.' });
        return;
      }
      const { user: updated } = await api.updateAccount(body);
      onUserChange(updated);
      setCurrentPassword('');
      setNewPassword('');
      setNotice({ kind: 'ok', text: newPassword ? 'Password changed. Other sessions were signed out.' : 'Profile updated.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof ApiError ? err.message : 'Could not save changes.' });
    } finally {
      setBusy(false);
    }
  }

  const providers = capabilities?.providers ?? [];
  const github = capabilities?.github;

  return (
    <div className="settings-stack">
      <section className="panel settings-panel">
        <div><h3>Appearance</h3><p>Stored on this device.</p></div>
        <div className="setting-row">
          <div><b id="theme-label">Theme</b><small>Applies immediately</small></div>
          <select aria-labelledby="theme-label" value={theme} onChange={e => onThemeChange(e.target.value as 'Dark' | 'Light')}>
            <option>Dark</option><option>Light</option>
          </select>
        </div>
        <div className="setting-row">
          <div><b id="lang-label">Workspace language</b><small>Interface language preference</small></div>
          <select aria-labelledby="lang-label" value={language} onChange={e => onLanguageChange(e.target.value)}>
            <option>English</option><option>বাংলা</option>
          </select>
        </div>
        {language !== 'English' && (
          <p className="settings-note" role="status">
            Language preference saved as “{language}”. Translated interface strings are not available yet, so the UI stays in English.
          </p>
        )}
      </section>

      <section className="panel settings-panel" aria-labelledby="providers-title">
        <div><h3 id="providers-title">AI providers</h3><p>Server-side keys — never sent to the browser.</p></div>
        {providers.length === 0 && <p className="muted small">Could not read provider status from the server.</p>}
        {providers.map(p => (
          <div className="setting-row" key={p.id}>
            <div>
              <b>{p.label}</b>
              <small>{p.configured ? <><Check size={12} aria-hidden="true"/> Key configured</> : 'No key on the server'}</small>
            </div>
            <span className={`status ${p.configured ? 'status-succeeded' : 'status-queued'}`}>
              {p.configured ? 'Ready' : 'Not configured'}
            </span>
          </div>
        ))}
        <p className="note">
          Set <code>OPENAI_API_KEY</code>, <code>OPENROUTER_API_KEY</code> or <code>ANTHROPIC_API_KEY</code> in the
          server environment, then restart. Keys are read only on the server and are never exposed by the API.
        </p>
      </section>

      <section className="panel settings-panel" aria-labelledby="github-title">
        <div><h3 id="github-title">GitHub connection</h3><p>Optional — used for repository access.</p></div>
        <div className="setting-row">
          <div>
            <b><Github size={14} aria-hidden="true"/> GitHub OAuth</b>
            <small>
              {github?.configured
                ? 'OAuth app configured on the server'
                : 'Requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET'}
            </small>
          </div>
          {github?.configured
            ? <CheckCircle2 size={18} className="ok" aria-hidden="true"/>
            : <XCircle size={18} className="muted" aria-hidden="true"/>}
        </div>
        {!github?.configured && (
          <p className="note">
            Create a GitHub OAuth app, set the client id/secret on the server, then connect. Tokens are encrypted at rest.
          </p>
        )}
      </section>

      <section className="panel settings-panel" aria-labelledby="account-title">
        <div><h3 id="account-title">Account</h3><p>{user.email}</p></div>
        <form onSubmit={saveAccount}>
          <label className="field">
            <span>Display name</span>
            <input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={80} autoComplete="name"/>
          </label>
          <label className="field">
            <span>Current password</span>
            <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}
              autoComplete="current-password" placeholder="Required to set a new password"/>
          </label>
          <label className="field">
            <span>New password</span>
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}
              autoComplete="new-password" minLength={10} placeholder="At least 10 characters"/>
          </label>
          {notice && (
            <div className={`alert ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
              {notice.kind === 'error' ? <AlertTriangle size={15} aria-hidden="true"/> : <CheckCircle2 size={15} aria-hidden="true"/>}
              <span>{notice.text}</span>
            </div>
          )}
          <button className="primary-btn compact" type="submit" disabled={busy}>
            {busy && <Loader2 size={15} className="spin" aria-hidden="true"/>} Save changes
          </button>
        </form>
      </section>
    </div>
  );
}
