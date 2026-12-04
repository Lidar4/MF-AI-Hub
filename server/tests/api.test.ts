import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, register, startHarness, type Harness } from './helpers.ts';
import { normaliseApiPath } from '../index.ts';

let h: Harness;
let cookie: string;
beforeAll(async () => { h = await startHarness(); cookie = await register(h); });
afterAll(async () => { await h.close(); });

describe('health and capabilities', () => {
  it('reports database health', async () => {
    const res = await call(h, '/api/health');
    expect(res.status).toBe(200);
    expect(res.json.status).toBe('ok');
    expect(res.json.database).toBe('ok');
  });

  it('reports provider configuration without leaking keys', async () => {
    const res = await call(h, '/api/capabilities');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.json.providers)).toBe(true);
    for (const p of res.json.providers) {
      expect(p).toHaveProperty('configured');
      expect(JSON.stringify(p)).not.toMatch(/sk-|api[_-]?key/i);
    }
  });
});

describe('routing', () => {
  it('collapses ids onto :id routes', () => {
    expect(normaliseApiPath('/api/agents/abc123')).toBe('/api/agents/:id');
    expect(normaliseApiPath('/api/conversations/abc123')).toBe('/api/conversations/:id');
    expect(normaliseApiPath('/api/tasks/abc123')).toBe('/api/tasks/:id');
    expect(normaliseApiPath('/api/tasks/abc123/run')).toBe('/api/tasks/:id/run');
    expect(normaliseApiPath('/api/plugins/abc123')).toBe('/api/plugins/:id');
    expect(normaliseApiPath('/api/health')).toBe('/api/health');
    expect(normaliseApiPath('/api/agents/abc/extra')).toBe('/api/agents/abc/extra');
  });

  it('serves the nested task run route', async () => {
    const created = await call(h, '/api/tasks', {
      method: 'POST', cookie, body: { title: 'Route check', prompt: 'hello' }
    });
    expect(created.status).toBe(201);
    const res = await call(h, `/api/tasks/${created.json.task.id}/run`, { method: 'POST', cookie });
    // Provider is unconfigured in tests, so the task must fail honestly, not 404.
    expect(res.status).toBe(200);
    expect(res.json.task.status).toBe('failed');
    expect(res.json.task.error).toMatch(/not configured/i);
  });
});

describe('agents', () => {
  it('creates, updates and deletes an agent', async () => {
    const created = await call(h, '/api/agents', {
      method: 'POST', cookie, body: { name: 'Planner', instructions: 'Plan things', temperature: 0.3 }
    });
    expect(created.status).toBe(201);
    const id = created.json.agent.id;

    const patched = await call(h, `/api/agents/${id}`, {
      method: 'PATCH', cookie, body: { name: 'Renamed', enabled: false }
    });
    expect(patched.status).toBe(200);
    expect(patched.json.agent.name).toBe('Renamed');
    expect(patched.json.agent.enabled).toBe(0);

    const deleted = await call(h, `/api/agents/${id}`, { method: 'DELETE', cookie });
    expect(deleted.status).toBe(200);

    const gone = await call(h, `/api/agents/${id}`, { method: 'PATCH', cookie, body: { name: 'x' } });
    expect(gone.status).toBe(404);
  });

  it('validates agent input', async () => {
    const res = await call(h, '/api/agents', { method: 'POST', cookie, body: { name: '' } });
    expect(res.status).toBe(400);

    const badTemp = await call(h, '/api/agents', {
      method: 'POST', cookie, body: { name: 'ok', temperature: 99 }
    });
    expect(badTemp.status).toBe(400);
  });
});

describe('tasks', () => {
  it('creates a queued task', async () => {
    const res = await call(h, '/api/tasks', {
      method: 'POST', cookie, body: { title: 'Do work', prompt: 'Perform the work' }
    });
    expect(res.status).toBe(201);
    expect(res.json.task.status).toBe('queued');
  });

  it('rejects empty task fields', async () => {
    expect((await call(h, '/api/tasks', { method: 'POST', cookie, body: { title: '', prompt: 'x' } })).status).toBe(400);
    expect((await call(h, '/api/tasks', { method: 'POST', cookie, body: { title: 'x', prompt: '' } })).status).toBe(400);
  });
});

describe('chat', () => {
  it('refuses to fabricate a response when no provider is configured', async () => {
    const res = await call(h, '/api/chat', { method: 'POST', cookie, body: { message: 'hello', provider: 'openai' } });
    expect(res.status).toBe(409);
    expect(res.json.error.code).toBe('provider_not_configured');
    expect(res.json.error.message).toMatch(/OPENAI_API_KEY/);
  });

  it('rejects an unknown provider', async () => {
    const res = await call(h, '/api/chat', { method: 'POST', cookie, body: { message: 'hello', provider: 'nope' } });
    expect(res.status).toBe(400);
  });

  it('validates message length', async () => {
    const res = await call(h, '/api/chat', {
      method: 'POST', cookie, body: { message: 'x'.repeat(9000), provider: 'openai' }
    });
    expect(res.status).toBe(400);
  });
});

describe('usage', () => {
  it('starts at zero for a new account and never invents figures', async () => {
    const fresh = await register(h, 'usage-fresh@example.com');
    const res = await call(h, '/api/usage', { cookie: fresh });
    expect(res.json.totals.requests).toBe(0);
    expect(res.json.totals.tokens).toBe(0);
    expect(res.json.byProvider).toEqual([]);
  });
});

describe('account', () => {
  it('updates the display name', async () => {
    const c = await register(h, 'acct@example.com');
    const res = await call(h, '/api/account', { method: 'PATCH', cookie: c, body: { displayName: 'Renamed' } });
    expect(res.status).toBe(200);
    expect(res.json.user.displayName).toBe('Renamed');
  });

  it('requires the current password to change it', async () => {
    const c = await register(h, 'pw@example.com');
    const bad = await call(h, '/api/account', {
      method: 'PATCH', cookie: c, body: { currentPassword: 'wrong', password: 'newpassword123' }
    });
    expect(bad.status).toBe(401);

    const good = await call(h, '/api/account', {
      method: 'PATCH', cookie: c, body: { currentPassword: 'supersecret123', password: 'newpassword123' }
    });
    expect(good.status).toBe(200);
  });

  it('revokes other sessions after a password change', async () => {
    const c1 = await register(h, 'multi@example.com');
    const c2 = (await call(h, '/api/auth/login', {
      method: 'POST', body: { email: 'multi@example.com', password: 'supersecret123' }
    })).setCookie!.split(';')[0];

    await call(h, '/api/account', {
      method: 'PATCH', cookie: c1, body: { currentPassword: 'supersecret123', password: 'brandnewpass123' }
    });

    const stillValid = await call(h, '/api/auth/me', { cookie: c2 });
    expect(stillValid.json.user).toBeNull();
  });
});

describe('github', () => {
  it('reports an honest unconfigured state', async () => {
    const res = await call(h, '/api/github/status', { cookie });
    expect(res.status).toBe(200);
    expect(res.json.connected).toBe(false);
    expect(res.json.configured).toBe(false);
  });

  it('refuses repo listing when not connected', async () => {
    const res = await call(h, '/api/github/repos', { cookie });
    expect(res.status).toBe(404);
  });
});
