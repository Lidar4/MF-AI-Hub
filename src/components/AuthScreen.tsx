import { useState } from 'react';
import { Sparkles, Loader2, ShieldAlert } from 'lucide-react';
import { api, ApiError, type User } from '../lib/api';

type Mode = 'login' | 'register';

/** Sign-in / sign-up screen. Real session cookies, real validation errors. */
export function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = mode === 'login'
        ? await api.login(email, password)
        : await api.register(email, password, displayName || undefined);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark"><Sparkles size={19} aria-hidden="true"/></div>
          <div><b>MF AI Hub</b><small>UNIVERSAL WORKSPACE</small></div>
        </div>

        <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="auth-sub">
          {mode === 'login'
            ? 'Sign in to reach your conversations, agents and tasks.'
            : 'Your conversations, agents and tasks are stored on this server.'}
        </p>

        <form onSubmit={submit} noValidate>
          {mode === 'register' && (
            <label className="field">
              <span>Display name</span>
              <input value={displayName} onChange={e => setDisplayName(e.target.value)} autoComplete="name" maxLength={80}/>
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input
              type="email" required value={email} onChange={e => setEmail(e.target.value)}
              autoComplete="email" aria-describedby={error ? 'auth-error' : undefined}
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password" required value={password} onChange={e => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={10} aria-describedby={error ? 'auth-error' : 'pw-hint'}
            />
          </label>
          {mode === 'register' && <small id="pw-hint" className="hint">At least 10 characters.</small>}

          {error && (
            <div className="alert error" role="alert" id="auth-error">
              <ShieldAlert size={15} aria-hidden="true"/><span>{error}</span>
            </div>
          )}

          <button className="primary-btn wide" type="submit" disabled={busy}>
            {busy && <Loader2 size={16} className="spin" aria-hidden="true"/>}
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <button className="link-btn center" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
          {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  );
}
