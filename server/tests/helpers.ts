/** Test harness: an isolated in-memory database and a real HTTP server per suite. */
import { createServer } from 'node:http';
import { openDatabase, type DB } from '../db/index.ts';
import { matchRoute, resetRateLimiters } from '../routes/api.ts';
import { normaliseApiPath } from '../index.ts';
import { readJson, sendError, setSecurityHeaders } from '../lib/http.ts';

export type Harness = {
  db: DB;
  baseUrl: string;
  close: () => Promise<void>;
  cookie: string;
};

/**
 * Starts the same routing logic the production entry point uses, but against an
 * in-memory database, so tests exercise real handlers rather than mocks.
 */
export async function startHarness(): Promise<Harness> {
  // Rate limiters are process-wide, so each harness starts from a clean slate.
  resetRateLimiters();
  const db = openDatabase(':memory:');
  const server = createServer(async (req, res) => {
    setSecurityHeaders(res);
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
    if (!url.pathname.startsWith('/api/')) { res.statusCode = 404; res.end(); return; }
    const handler = matchRoute(req.method ?? 'GET', url.pathname)
      ?? matchRoute(req.method ?? 'GET', normaliseApiPath(url.pathname));
    if (!handler) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { code: 'not_found', message: 'no route' } }));
      return;
    }
    try {
      await handler({ db, req, res, url, body: () => readJson(req) });
    } catch (err) {
      if (!res.headersSent) sendError(res, err);
      else res.end();
    }
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return {
    db,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>(resolve => { server.close(() => { db.close(); resolve(); }); }),
    cookie: ''
  };
}

type Init = { method?: string; body?: unknown; cookie?: string };

export async function call(h: Harness, path: string, init: Init = {}): Promise<{ status: number; json: any; setCookie: string | null }> {
  const res = await fetch(`${h.baseUrl}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(init.cookie ? { Cookie: init.cookie } : {})
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {})
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') };
}

/** Registers a user and returns the session cookie. */
export async function register(h: Harness, email = 'test@example.com', password = 'supersecret123'): Promise<string> {
  const res = await call(h, '/api/auth/register', { method: 'POST', body: { email, password, displayName: 'Test' } });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.json)}`);
  const cookie = (res.setCookie ?? '').split(';')[0];
  if (!cookie) throw new Error('no session cookie returned');
  return cookie;
}
