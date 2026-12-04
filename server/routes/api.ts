/** Route table. Every handler authenticates, validate input, and scopes queries by user. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DB } from '../db/index.ts';
import { config, providerStatus, PROVIDERS, type ProviderId } from '../lib/config.ts';
import {
  badRequest, bool, email as parseEmail, notFound, num, oneOf, optionalStr,
  password as parsePassword, readJson, sendJson, str, unauthorized
} from '../lib/http.ts';
import { hashPassword, verifyPassword, newId, encryptSecret, decryptSecret } from '../lib/crypto.ts';
import {
  clearSessionCookie, createSession, currentUser, requireUser, revokeSession, setSessionCookie, toPublicUser
} from '../lib/auth.ts';
import { complete, isConfigured, resolveProvider, streamChat, type ChatMessage } from '../services/ai.ts';
import {
  installPlugin, listPlugins, setPluginEnabled, uninstallPlugin, updatePluginConfig, toolImplementations
} from '../services/plugins.ts';
import { RateLimiter } from '../lib/ratelimit.ts';

export type Ctx = { db: DB; req: IncomingMessage; res: ServerResponse; url: URL; body: () => Promise<unknown> };

const authLimiter = new RateLimiter(10, 60_000);
const aiLimiter = new RateLimiter(20, 60_000);

type Handler = (ctx: Ctx) => Promise<void> | void;

const routes = new Map<string, Handler>();

function route(method: string, path: string, handler: Handler): void {
  routes.set(`${method} ${path}`, handler);
}

export function matchRoute(method: string, pathname: string): Handler | undefined {
  return routes.get(`${method} ${pathname}`);
}

const now = () => new Date().toISOString();

/* ------------------------------- health ------------------------------- */

route('GET', '/api/health', ({ res, db }) => {
  const userCount = Number((db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c);
  sendJson(res, 200, {
    status: 'ok',
    time: now(),
    version: '0.2.0',
    database: 'ok',
    users: userCount
  });
});

/** What this deployment can actually do — drives honest UI states. */
route('GET', '/api/capabilities', ({ res }) => {
  sendJson(res, 200, {
    providers: providerStatus(),
    github: { configured: Boolean(config.github.clientId && config.github.clientSecret) },
    plugins: { toolImplementations: toolImplementations() }
  });
});

/* --------------------------------- auth -------------------------------- */

route('POST', '/api/auth/register', async ({ db, req, res, body }) => {
  authLimiter.check(clientIp(req));
  const data = (await body()) as Record<string, unknown>;
  const emailValue = parseEmail(data.email);
  const passwordValue = parsePassword(data.password);
  const displayName = optionalStr(data.displayName, 'displayName', { max: 80 }) || emailValue.split('@')[0];

  if (db.prepare('SELECT id FROM users WHERE email = ?').get(emailValue)) {
    throw badRequest('An account with that email already exists', { field: 'email' });
  }
  const { hash, salt } = await hashPassword(passwordValue);
  const id = newId();
  db.prepare(`INSERT INTO users (id, email, password_hash, password_salt, display_name, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`)
    .run(id, emailValue, hash, salt, displayName, now());

  const { token } = createSession(db, id);
  setSessionCookie(res, token);
  const row = db.prepare('SELECT id, email, display_name, created_at FROM users WHERE id = ?')
    .get(id) as { id: string; email: string; display_name: string; created_at: string };
  sendJson(res, 201, { user: toPublicUser(row) });
});

route('POST', '/api/auth/login', async ({ db, req, res, body }) => {
  authLimiter.check(clientIp(req));
  const data = (await body()) as Record<string, unknown>;
  const emailValue = parseEmail(data.email);
  const passwordValue = str(data.password, 'password', { max: 200 });

  const row = db.prepare('SELECT id, email, password_hash, password_salt, display_name, created_at FROM users WHERE email = ?')
    .get(emailValue) as { id: string; email: string; password_hash: string; password_salt: string; display_name: string; created_at: string } | undefined;

  // Uniform failure message so account existence is not disclosed.
  const ok = row ? await verifyPassword(passwordValue, row.password_hash, row.password_salt) : false;
  if (!row || !ok) throw unauthorized('Invalid email or password');

  const { token } = createSession(db, row.id);
  setSessionCookie(res, token);
  sendJson(res, 200, { user: toPublicUser(row) });
});

route('POST', '/api/auth/logout', ({ db, req, res }) => {
  revokeSession(db, req);
  clearSessionCookie(res);
  sendJson(res, 200, { ok: true });
});

route('GET', '/api/auth/me', ({ db, req, res }) => {
  const user = currentUser(db, req);
  sendJson(res, 200, { user });
});

/* ----------------------------- conversations --------------------------- */

route('GET', '/api/conversations', ({ db, req, res }) => {
  const user = requireUser(db, req);
  const rows = db.prepare(`SELECT id, title, model, provider, created_at, updated_at
                           FROM conversations WHERE user_id = ? ORDER BY updated_at DESC`).all(user.id);
  sendJson(res, 200, { conversations: rows });
});

route('POST', '/api/conversations', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  const data = (await body()) as Record<string, unknown>;
  const provider = resolveProvider(optionalStr(data.provider, 'provider') || 'openai');
  const model = optionalStr(data.model, 'model') || PROVIDERS[provider].defaultModel;
  const title = optionalStr(data.title, 'title', { max: 120 }) || 'New conversation';
  const id = newId();
  db.prepare(`INSERT INTO conversations (id, user_id, title, model, provider, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, user.id, title, model, provider, now(), now());
  sendJson(res, 201, {
    conversation: { id, title, model, provider, created_at: now(), updated_at: now() }
  });
});

function ownedConversation(db: DB, userId: string, id: string) {
  const row = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .get(id, userId) as { id: string; title: string; model: string; provider: string } | undefined;
  if (!row) throw notFound('Conversation not found');
  return row;
}

route('GET', '/api/conversations/:id', ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  const conversation = ownedConversation(db, user.id, id);
  const messages = db.prepare('SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at')
    .all(id);
  sendJson(res, 200, { conversation, messages });
});

route('DELETE', '/api/conversations/:id', ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  ownedConversation(db, user.id, id);
  db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
  sendJson(res, 200, { ok: true });
});

/**
 * Streaming chat. Responds with Server-Sent Events: `delta`, `usage`, `done`,
 * `error`. History is persisted as it streams so a dropped connection keeps the
 * assistant text produced so far.
 */
route('POST', '/api/chat', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  aiLimiter.check(clientIp(req));
  const data = (await body()) as Record<string, unknown>;

  const provider = resolveProvider(optionalStr(data.provider, 'provider') || 'openai');
  const model = optionalStr(data.model, 'model') || PROVIDERS[provider].defaultModel;
  const content = str(data.message, 'message', { max: 8000 });
  const conversationId = optionalStr(data.conversationId, 'conversationId');
  const temperature = num(data.temperature ?? 0.7, 'temperature', { min: 0, max: 2 });

  if (!isConfigured(provider)) {
    // Honest, actionable state — never a fabricated answer.
    throw new (await import('../lib/http.ts')).HttpError(
      409,
      `${PROVIDERS[provider].label} is not configured on this server. Add ${PROVIDERS[provider].keyEnv} to enable chat.`,
      'provider_not_configured'
    );
  }

  let convo = conversationId ? ownedConversation(db, user.id, conversationId) : null;
  if (!convo) {
    const id = newId();
    db.prepare(`INSERT INTO conversations (id, user_id, title, model, provider, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(id, user.id, content.slice(0, 60), model, provider, now(), now());
    convo = { id, title: content.slice(0, 60), model, provider };
  }

  const history = db.prepare(`SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at`)
    .all(convo.id) as { role: ChatMessage['role']; content: string }[];

  db.prepare('INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(newId(), convo.id, 'user', content, now());

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (event: unknown) => res.write(`data: ${JSON.stringify(event)}\n\n`);

  let assistantText = '';
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let failure: { code: string; message: string } | null = null;

  send({ type: 'conversation', conversationId: convo.id, title: convo.title });

  try {
    for await (const event of streamChat({
      provider,
      model,
      temperature,
      messages: [...history, { role: 'user', content }]
    })) {
      if (event.type === 'delta') { assistantText += event.text; send(event); }
      else if (event.type === 'usage') { usage = event.usage; send(event); }
      // `done` is deliberately deferred until the assistant row is committed,
      // so a client that reloads history on `done` cannot miss the reply.
    }
  } catch (err) {
    const e = err as { code?: string; message?: string };
    failure = { code: e.code ?? 'provider_error', message: e.message ?? 'The provider request failed.' };
    send({ type: 'error', ...failure });
  }

  if (assistantText) {
    db.prepare('INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(newId(), convo.id, 'assistant', assistantText, now());
  }
  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now(), convo.id);

  send({ type: 'done' });

  db.prepare(`INSERT INTO usage_events
    (id, user_id, kind, provider, model, prompt_tokens, completion_tokens, total_tokens, ok, error_code, created_at)
    VALUES (?, ?, 'chat', ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(newId(), user.id, provider, model, usage.promptTokens, usage.completionTokens,
      usage.totalTokens, failure ? 0 : 1, failure?.code ?? null, now());

  res.end();
});

/* -------------------------------- agents ------------------------------- */

route('GET', '/api/agents', ({ db, req, res }) => {
  const user = requireUser(db, req);
  sendJson(res, 200, {
    agents: db.prepare(`SELECT id, name, description, instructions, model, temperature, enabled, created_at, updated_at
                        FROM agents WHERE user_id = ? ORDER BY created_at DESC`).all(user.id)
  });
});

route('POST', '/api/agents', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  const data = (await body()) as Record<string, unknown>;
  const name = str(data.name, 'name', { max: 80 });
  const description = optionalStr(data.description, 'description', { max: 300 });
  const instructions = optionalStr(data.instructions, 'instructions', { max: 4000 });
  const provider = resolveProvider(optionalStr(data.provider, 'provider') || 'openai');
  const model = optionalStr(data.model, 'model') || PROVIDERS[provider].defaultModel;
  const temperature = num(data.temperature ?? 0.7, 'temperature', { min: 0, max: 2 });

  const id = newId();
  db.prepare(`INSERT INTO agents (id, user_id, name, description, instructions, model, temperature, enabled, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    .run(id, user.id, name, description, instructions, `${provider}:${model}`, temperature, now(), now());
  sendJson(res, 201, {
    agent: { id, name, description, instructions, model: `${provider}:${model}`, temperature, enabled: 1 }
  });
});

function ownedAgent(db: DB, userId: string, id: string) {
  const row = db.prepare('SELECT * FROM agents WHERE id = ? AND user_id = ?').get(id, userId) as
    | { id: string; name: string; instructions: string; model: string; temperature: number; enabled: number } | undefined;
  if (!row) throw notFound('Agent not found');
  return row;
}

route('PATCH', '/api/agents/:id', async ({ db, req, res, url, body }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  const existing = ownedAgent(db, user.id, id);
  const data = (await body()) as Record<string, unknown>;
  const name = data.name === undefined ? existing.name : str(data.name, 'name', { max: 80 });
  const instructions = data.instructions === undefined ? existing.instructions : optionalStr(data.instructions, 'instructions', { max: 4000 });
  const enabled = data.enabled === undefined ? existing.enabled : bool(data.enabled, 'enabled') ? 1 : 0;
  const temperature = data.temperature === undefined ? existing.temperature : num(data.temperature, 'temperature', { min: 0, max: 2 });
  db.prepare('UPDATE agents SET name = ?, instructions = ?, enabled = ?, temperature = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .run(name, instructions, enabled, temperature, now(), id, user.id);
  sendJson(res, 200, { agent: ownedAgent(db, user.id, id) });
});

route('DELETE', '/api/agents/:id', ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  ownedAgent(db, user.id, id);
  db.prepare('DELETE FROM agents WHERE id = ?').run(id);
  sendJson(res, 200, { ok: true });
});

/* --------------------------------- tasks ------------------------------- */

route('GET', '/api/tasks', ({ db, req, res }) => {
  const user = requireUser(db, req);
  sendJson(res, 200, {
    tasks: db.prepare(`SELECT id, agent_id, title, prompt, status, result, error, created_at, updated_at
                       FROM tasks WHERE user_id = ? ORDER BY created_at DESC`).all(user.id)
  });
});

route('POST', '/api/tasks', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  const data = (await body()) as Record<string, unknown>;
  const title = str(data.title, 'title', { max: 120 });
  const prompt = str(data.prompt, 'prompt', { max: 4000 });
  const agentId = optionalStr(data.agentId, 'agentId');
  if (agentId) ownedAgent(db, user.id, agentId);

  const id = newId();
  db.prepare(`INSERT INTO tasks (id, user_id, agent_id, title, prompt, status, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 'queued', ?, ?)`)
    .run(id, user.id, agentId || null, title, prompt, now(), now());
  sendJson(res, 201, { task: { id, title, prompt, status: 'queued', agentId: agentId || null } });
});

route('DELETE', '/api/tasks/:id', ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  const row = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(id, user.id);
  if (!row) throw notFound('Task not found');
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  sendJson(res, 200, { ok: true });
});

/** Executes a queued task synchronously and records the outcome. */
route('POST', '/api/tasks/:id/run', async ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  aiLimiter.check(clientIp(req));
  const id = url.pathname.split('/')[3];
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, user.id) as
    | { id: string; agent_id: string | null; prompt: string; status: string } | undefined;
  if (!task) throw notFound('Task not found');
  if (task.status === 'running') throw badRequest('Task is already running');

  const agent = task.agent_id ? ownedAgent(db, user.id, task.agent_id) : null;
  const provider = resolveProvider(agent ? agent.model.split(':')[0] : 'openai');
  const model = agent ? agent.model.split(':').slice(1).join(':') : PROVIDERS[provider].defaultModel;

  db.prepare("UPDATE tasks SET status = 'running', updated_at = ? WHERE id = ?").run(now(), id);
  try {
    const result = await complete({
      provider,
      model,
      temperature: agent?.temperature ?? 0.7,
      messages: [
        { role: 'system', content: agent?.instructions || 'You are a helpful assistant completing a task.' },
        { role: 'user', content: task.prompt }
      ]
    });
    db.prepare("UPDATE tasks SET status = 'succeeded', result = ?, error = NULL, updated_at = ? WHERE id = ?")
      .run(result.text, now(), id);
    db.prepare(`INSERT INTO usage_events
      (id, user_id, kind, provider, model, prompt_tokens, completion_tokens, total_tokens, ok, created_at)
      VALUES (?, ?, 'task', ?, ?, ?, ?, ?, 1, ?)`)
      .run(newId(), user.id, provider, model, result.usage.promptTokens, result.usage.completionTokens,
        result.usage.totalTokens, now());
    sendJson(res, 200, { task: db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) });
  } catch (err) {
    const e = err as { code?: string; message?: string };
    db.prepare("UPDATE tasks SET status = 'failed', error = ?, updated_at = ? WHERE id = ?")
      .run(e.message ?? 'Execution failed', now(), id);
    db.prepare(`INSERT INTO usage_events
      (id, user_id, kind, provider, model, ok, error_code, created_at)
      VALUES (?, ?, 'task', ?, ?, 0, ?, ?)`)
      .run(newId(), user.id, provider, model, e.code ?? 'error', now());
    sendJson(res, 200, { task: db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) });
  }
});

/* -------------------------------- plugins ------------------------------ */

route('GET', '/api/plugins', ({ db, req, res }) => {
  const user = requireUser(db, req);
  sendJson(res, 200, { plugins: listPlugins(db, user.id) });
});

route('POST', '/api/plugins', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  const data = (await body()) as Record<string, unknown>;
  const plugin = installPlugin(db, user.id, data.manifest);
  sendJson(res, 201, { plugin });
});

route('PATCH', '/api/plugins/:id', async ({ db, req, res, url, body }) => {
  const user = requireUser(db, req);
  const id = url.pathname.split('/')[3];
  const data = (await body()) as Record<string, unknown>;
  if (data.enabled !== undefined) {
    setPluginEnabled(db, user.id, id, bool(data.enabled, 'enabled'));
  }
  if (data.config !== undefined) {
    if (!data.config || typeof data.config !== 'object' || Array.isArray(data.config)) {
      throw badRequest('config must be an object');
    }
    updatePluginConfig(db, user.id, id, data.config as Record<string, unknown>);
  }
  sendJson(res, 200, { plugins: listPlugins(db, user.id) });
});

route('DELETE', '/api/plugins/:id', ({ db, req, res, url }) => {
  const user = requireUser(db, req);
  uninstallPlugin(db, user.id, url.pathname.split('/')[3]);
  sendJson(res, 200, { ok: true });
});

/* --------------------------------- usage ------------------------------- */

route('GET', '/api/usage', ({ db, req, res }) => {
  const user = requireUser(db, req);
  const totals = db.prepare(`SELECT
      COUNT(*) AS requests,
      COALESCE(SUM(total_tokens), 0) AS tokens,
      COALESCE(SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END), 0) AS errors
    FROM usage_events WHERE user_id = ?`).get(user.id);
  const byProvider = db.prepare(`SELECT provider, model, COUNT(*) AS requests,
      COALESCE(SUM(total_tokens),0) AS tokens
    FROM usage_events WHERE user_id = ? GROUP BY provider, model ORDER BY requests DESC`).all(user.id);
  const recent = db.prepare(`SELECT id, kind, provider, model, total_tokens, ok, error_code, created_at
    FROM usage_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`).all(user.id);
  sendJson(res, 200, { totals, byProvider, recent });
});

/* ---------------------------- account/settings ------------------------- */

route('PATCH', '/api/account', async ({ db, req, res, body }) => {
  const user = requireUser(db, req);
  const data = (await body()) as Record<string, unknown>;
  if (data.displayName !== undefined) {
    const name = str(data.displayName, 'displayName', { max: 80 });
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, user.id);
  }
  if (data.password !== undefined) {
    const current = str(data.currentPassword, 'currentPassword', { max: 200 });
    const next = parsePassword(data.password);
    const row = db.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
      .get(user.id) as { password_hash: string; password_salt: string };
    if (!(await verifyPassword(current, row.password_hash, row.password_salt))) {
      throw unauthorized('Current password is incorrect');
    }
    const { hash, salt } = await hashPassword(next);
    db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(hash, salt, user.id);
    // Password change invalidates every other session.
    db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ?').run(now(), user.id);
  }
  const row = db.prepare('SELECT id, email, display_name, created_at FROM users WHERE id = ?')
    .get(user.id) as { id: string; email: string; display_name: string; created_at: string };
  sendJson(res, 200, { user: toPublicUser(row) });
});

route('GET', '/api/sessions', ({ db, req, res }) => {
  const user = requireUser(db, req);
  const rows = db.prepare(`SELECT id, created_at, expires_at, revoked_at FROM sessions
    WHERE user_id = ? ORDER BY created_at DESC`).all(user.id);
  sendJson(res, 200, { sessions: rows });
});

/* --------------------------- github connection ------------------------- */

/**
 * GitHub OAuth. Tokens are encrypted at rest and never returned to the browser;
 * the client only ever sees the account login and granted scopes.
 */
route('GET', '/api/github/status', ({ db, req, res }) => {
  const user = requireUser(db, req);
  const row = db.prepare('SELECT account_login, scopes, created_at FROM connections WHERE user_id = ? AND provider = ?')
    .get(user.id, 'github') as { account_login: string; scopes: string; created_at: string } | undefined;
  sendJson(res, 200, {
    configured: Boolean(config.github.clientId && config.github.clientSecret),
    connected: Boolean(row),
    account: row ? { login: row.account_login, scopes: row.scopes, connectedAt: row.created_at } : null
  });
});

route('GET', '/api/github/repos', async ({ db, req, res }) => {
  const user = requireUser(db, req);
  const row = db.prepare('SELECT access_token_enc FROM connections WHERE user_id = ? AND provider = ?')
    .get(user.id, 'github') as { access_token_enc: string } | undefined;
  if (!row) throw notFound('GitHub is not connected');

  const token = decryptSecret(row.access_token_enc, config.encryptionKey);
  const upstream = await fetch('https://api.github.com/user/repos?per_page=30&sort=updated', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'MF-AI-Hub'
    }
  });
  if (!upstream.ok) {
    throw badRequest(`GitHub rejected the request (${upstream.status}). You may need to reconnect.`);
  }
  const repos = (await upstream.json()) as { id: number; full_name: string; private: boolean; default_branch: string; html_url: string }[];
  sendJson(res, 200, {
    repos: repos.map(r => ({
      id: r.id, fullName: r.full_name, private: r.private,
      defaultBranch: r.default_branch, url: r.html_url
    }))
  });
});

export { encryptSecret };
export const apiRateLimiter = aiLimiter;

/** Clears all in-process rate-limit state. Used by tests and on config reload. */
export function resetRateLimiters(): void {
  authLimiter.reset();
  aiLimiter.reset();
}

function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (raw) return raw.split(',')[0].trim();
  return req.socket.remoteAddress ?? 'unknown';
}
