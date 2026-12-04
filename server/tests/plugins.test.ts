import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, register, startHarness, type Harness } from './helpers.ts';
import { validateManifest, ManifestError } from '../services/plugins.ts';

let h: Harness;
let cookie: string;
beforeAll(async () => { h = await startHarness(); cookie = await register(h); });
afterAll(async () => { await h.close(); });

const validManifest = {
  name: 'text-tools',
  version: '1.0.0',
  description: 'Text utilities',
  permissions: ['workspace.read'],
  tools: [{
    name: 'text_stats',
    description: 'Count words and characters',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }
  }]
};

describe('manifest validation', () => {
  it('accepts a valid manifest', () => {
    const m = validateManifest(validManifest);
    expect(m.name).toBe('text-tools');
    expect(m.tools).toHaveLength(1);
  });

  it('rejects non-object input', () => {
    expect(() => validateManifest(null)).toThrow(ManifestError);
    expect(() => validateManifest('string')).toThrow(ManifestError);
  });

  it('rejects invalid names and versions', () => {
    expect(() => validateManifest({ ...validManifest, name: 'A' })).toThrow(/name/);
    expect(() => validateManifest({ ...validManifest, name: 'has spaces' })).toThrow(/name/);
    expect(() => validateManifest({ ...validManifest, version: 'v1' })).toThrow(/version/);
  });

  it('rejects unknown permissions instead of ignoring them', () => {
    expect(() => validateManifest({ ...validManifest, permissions: ['filesystem'] }))
      .toThrow(/unknown permission/);
    expect(() => validateManifest({ ...validManifest, permissions: ['root'] }))
      .toThrow(/unknown permission/);
  });

  it('rejects malformed tools', () => {
    expect(() => validateManifest({ ...validManifest, tools: [{ name: 'bad name' }] })).toThrow(/tools\[0\]/);
    expect(() => validateManifest({ ...validManifest, tools: [validManifest.tools[0], validManifest.tools[0]] }))
      .toThrow(/duplicate tool/);
    expect(() => validateManifest({ ...validManifest, tools: [{ name: 'ok_tool', description: '', inputSchema: {} }] }))
      .toThrow(/description/);
  });

  it('caps the number of tools', () => {
    const tools = Array.from({ length: 21 }, (_, i) => ({ name: `tool_${i}`, description: 'd', inputSchema: {} }));
    expect(() => validateManifest({ ...validManifest, tools })).toThrow(/at most 20/);
  });
});

describe('plugin lifecycle', () => {
  it('installs, toggles, configures and uninstalls', async () => {
    const installed = await call(h, '/api/plugins', { method: 'POST', cookie, body: { manifest: validManifest } });
    expect(installed.status).toBe(201);
    expect(installed.json.plugin.enabled).toBe(false);
    const id = installed.json.plugin.id;

    const enabled = await call(h, `/api/plugins/${id}`, { method: 'PATCH', cookie, body: { enabled: true } });
    expect(enabled.status).toBe(200);
    expect(enabled.json.plugins[0].enabled).toBe(true);

    const configured = await call(h, `/api/plugins/${id}`, {
      method: 'PATCH', cookie, body: { config: { prefix: '>' } }
    });
    expect(configured.json.plugins[0].config).toEqual({ prefix: '>' });

    const removed = await call(h, `/api/plugins/${id}`, { method: 'DELETE', cookie });
    expect(removed.status).toBe(200);
    const list = await call(h, '/api/plugins', { cookie });
    expect(list.json.plugins).toHaveLength(0);
  });

  it('rejects duplicate installs', async () => {
    const c = await register(h, 'dupe-plugin@example.com');
    await call(h, '/api/plugins', { method: 'POST', cookie: c, body: { manifest: validManifest } });
    const again = await call(h, '/api/plugins', { method: 'POST', cookie: c, body: { manifest: validManifest } });
    expect(again.status).toBe(409);
  });

  it('returns 400 (not 500) for an invalid manifest', async () => {
    const res = await call(h, '/api/plugins', {
      method: 'POST', cookie, body: { manifest: { ...validManifest, permissions: ['filesystem'] } }
    });
    expect(res.status).toBe(400);
    expect(res.json.error.code).toBe('bad_request');
  });

  it('refuses to enable plugins needing a network sandbox it cannot provide', async () => {
    const c = await register(h, 'net-plugin@example.com');
    const installed = await call(h, '/api/plugins', {
      method: 'POST', cookie: c, body: { manifest: { ...validManifest, name: 'net-tools', permissions: ['network'] } }
    });
    const res = await call(h, `/api/plugins/${installed.json.plugin.id}`, {
      method: 'PATCH', cookie: c, body: { enabled: true }
    });
    expect(res.status).toBe(403);
    expect(res.json.error.message).toMatch(/cannot sandbox/i);
  });

  it('isolates plugins between users', async () => {
    const owner = await register(h, 'owner@example.com');
    const other = await register(h, 'other@example.com');
    const installed = await call(h, '/api/plugins', { method: 'POST', cookie: owner, body: { manifest: validManifest } });

    const otherList = await call(h, '/api/plugins', { cookie: other });
    expect(otherList.json.plugins).toHaveLength(0);

    const crossDelete = await call(h, `/api/plugins/${installed.json.plugin.id}`, { method: 'DELETE', cookie: other });
    expect(crossDelete.status).toBe(404);
  });
});
