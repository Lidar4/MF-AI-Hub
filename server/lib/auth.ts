/** Session-backed authentication. Sessions are opaque tokens; only hashes are stored. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DB } from '../db/index.ts';
import { config } from './config.ts';
import { newId, newSessionToken, sha256 } from './crypto.ts';
import { parseCookies, serializeCookie, unauthorized } from './http.ts';

export type AuthUser = { id: string; email: string; displayName: string; createdAt: string };
export type Session = { id: string; userId: string; expiresAt: string };

type UserRow = {
  id: string; email: string; display_name: string; created_at: string;
};

export function createSession(db: DB, userId: string): { token: string; expiresAt: string } {
  const { token, tokenHash } = newSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.sessionTtlMs).toISOString();
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at)
              VALUES (?, ?, ?, ?, ?)`)
    .run(newId(), userId, tokenHash, now.toISOString(), expiresAt);
  return { token, expiresAt };
}

export function setSessionCookie(res: ServerResponse, token: string): void {
  res.setHeader('Set-Cookie', serializeCookie(config.sessionCookieName, token, {
    maxAgeSeconds: Math.floor(config.sessionTtlMs / 1000),
    secure: config.isProduction
  }));
}

export function clearSessionCookie(res: ServerResponse): void {
  res.setHeader('Set-Cookie', serializeCookie(config.sessionCookieName, '', {
    maxAgeSeconds: 0, secure: config.isProduction
  }));
}

/** Resolves the session from the cookie, treating expired or revoked sessions as absent. */
export function currentSession(db: DB, req: IncomingMessage): Session | null {
  const token = parseCookies(req)[config.sessionCookieName];
  if (!token) return null;
  const row = db.prepare(`SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE token_hash = ?`)
    .get(sha256(token)) as { id: string; user_id: string; expires_at: string; revoked_at: string | null } | undefined;
  if (!row || row.revoked_at) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return { id: row.id, userId: row.user_id, expiresAt: row.expires_at };
}

export function currentUser(db: DB, req: IncomingMessage): AuthUser | null {
  const session = currentSession(db, req);
  if (!session) return null;
  const row = db.prepare('SELECT id, email, display_name, created_at FROM users WHERE id = ?')
    .get(session.userId) as UserRow | undefined;
  if (!row) return null;
  return { id: row.id, email: row.email, displayName: row.display_name, createdAt: row.created_at };
}

/** Throwing variant used by protected routes. */
export function requireUser(db: DB, req: IncomingMessage): AuthUser {
  const user = currentUser(db, req);
  if (!user) throw unauthorized();
  return user;
}

export function revokeSession(db: DB, req: IncomingMessage): void {
  const token = parseCookies(req)[config.sessionCookieName];
  if (!token) return;
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .run(new Date().toISOString(), sha256(token));
}

export const toPublicUser = (row: UserRow): AuthUser => ({
  id: row.id, email: row.email, displayName: row.display_name, createdAt: row.created_at
});
