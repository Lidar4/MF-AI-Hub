import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, register, startHarness, type Harness } from './helpers.ts';

let h: Harness;
beforeAll(async () => { h = await startHarness(); });
afterAll(async () => { await h.close(); });

describe('registration', () => {
  it('creates an account and returns a session cookie', async () => {
    const res = await call(h, '/api/auth/register', {
      method: 'POST',
      body: { email: 'new@example.com', password: 'supersecret123', displayName: 'New' }
    });
    expect(res.status).toBe(201);
    expect(res.json.user.email).toBe('new@example.com');
    expect(res.json.user).not.toHaveProperty('password_hash');
    expect(res.setCookie).toContain('HttpOnly');
    expect(res.setCookie).toContain('SameSite=Lax');
  });

  it('rejects weak passwords', async () => {
    const res = await call(h, '/api/auth/register', { method: 'POST', body: { email: 'a@b.com', password: 'short' } });
    expect(res.status).toBe(400);
    expect(res.json.error.details.field).toBe('password');
  });

  it('rejects invalid emails', async () => {
    const res = await call(h, '/api/auth/register', { method: 'POST', body: { email: 'nope', password: 'supersecret123' } });
    expect(res.status).toBe(400);
  });

  it('rejects duplicate emails', async () => {
    await call(h, '/api/auth/register', { method: 'POST', body: { email: 'dupe@example.com', password: 'supersecret123' } });
    const res = await call(h, '/api/auth/register', { method: 'POST', body: { email: 'dupe@example.com', password: 'supersecret123' } });
    expect(res.status).toBe(400);
  });
});

describe('login', () => {
  it('accepts correct credentials and rejects wrong ones', async () => {
    await call(h, '/api/auth/register', { method: 'POST', body: { email: 'login@example.com', password: 'supersecret123' } });

    const ok = await call(h, '/api/auth/login', { method: 'POST', body: { email: 'login@example.com', password: 'supersecret123' } });
    expect(ok.status).toBe(200);

    const bad = await call(h, '/api/auth/login', { method: 'POST', body: { email: 'login@example.com', password: 'wrongpassword123' } });
    expect(bad.status).toBe(401);
    expect(bad.json.error.message).toBe('Invalid email or password');
  });

  it('does not disclose whether an account exists', async () => {
    const missing = await call(h, '/api/auth/login', { method: 'POST', body: { email: 'ghost@example.com', password: 'supersecret123' } });
    expect(missing.status).toBe(401);
    expect(missing.json.error.message).toBe('Invalid email or password');
  });
});

describe('sessions', () => {
  it('returns the current user for a valid session', async () => {
    const cookie = await register(h, 'session@example.com');
    const me = await call(h, '/api/auth/me', { cookie });
    expect(me.status).toBe(200);
    expect(me.json.user.email).toBe('session@example.com');
  });

  it('rejects protected routes without a session', async () => {
    for (const path of ['/api/agents', '/api/tasks', '/api/plugins', '/api/usage', '/api/conversations']) {
      const res = await call(h, path);
      expect(res.status, path).toBe(401);
    }
  });

  it('invalidates the session on logout', async () => {
    const cookie = await register(h, 'logout@example.com');
    expect((await call(h, '/api/auth/me', { cookie })).json.user).not.toBeNull();

    await call(h, '/api/auth/logout', { method: 'POST', cookie });
    const after = await call(h, '/api/auth/me', { cookie });
    expect(after.json.user).toBeNull();
  });

  it('rejects a forged session cookie', async () => {
    const res = await call(h, '/api/auth/me', { cookie: 'mf_session=forged-token-value' });
    expect(res.json.user).toBeNull();
  });
});

describe('authorization / data isolation', () => {
  it('never exposes another user\'s records', async () => {
    const alice = await register(h, 'alice-iso@example.com');
    const bob = await register(h, 'bob-iso@example.com');

    const created = await call(h, '/api/agents', {
      method: 'POST', cookie: alice, body: { name: 'Alice Agent', provider: 'openai' }
    });
    expect(created.status).toBe(201);
    const agentId = created.json.agent.id;

    const bobList = await call(h, '/api/agents', { cookie: bob });
    expect(bobList.json.agents).toHaveLength(0);

    // Cross-user access returns 404 (not 403) so ids cannot be probed.
    const bobPatch = await call(h, `/api/agents/${agentId}`, { method: 'PATCH', cookie: bob, body: { name: 'Hijacked' } });
    expect(bobPatch.status).toBe(404);

    const bobDelete = await call(h, `/api/agents/${agentId}`, { method: 'DELETE', cookie: bob });
    expect(bobDelete.status).toBe(404);

    const aliceList = await call(h, '/api/agents', { cookie: alice });
    expect(aliceList.json.agents[0].name).toBe('Alice Agent');
  });
});
