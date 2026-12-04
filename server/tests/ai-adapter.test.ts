/**
 * Exercises the real provider adapter against a local OpenAI-compatible SSE stub.
 * This validates streaming, usage accounting and error classification without
 * requiring a real provider key or outbound network access.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';

const KEY = 'test-key-123';
// Set before importing any module that snapshots process.env.
process.env.OPENAI_API_KEY = KEY;
let stub: Server;
let baseUrl: string;
let failNext = false;

let streamChat: typeof import('../services/ai.ts').streamChat;
let complete: typeof import('../services/ai.ts').complete;
let classifyUpstream: typeof import('../services/ai.ts').classifyUpstream;

beforeAll(async () => {
  stub = createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      if (failNext) {
        failNext = false;
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end('{"error":{"message":"rate limited"}}');
        return;
      }
      if (req.headers.authorization !== `Bearer ${KEY}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end('{"error":{"message":"bad key"}}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      for (const piece of ['Hello', ' world']) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
      }
      res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } })}\n\n`);
      res.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>(r => stub.listen(0, '127.0.0.1', r));
  const addr = stub.address();
  baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/v1`;

  process.env.OPENAI_BASE_URL = baseUrl;
  const ai = await import('../services/ai.ts');
  streamChat = ai.streamChat;
  complete = ai.complete;
  classifyUpstream = ai.classifyUpstream;
});

afterAll(async () => {
  await new Promise<void>(r => stub.close(() => r()));
});

describe('streaming adapter', () => {
  it('streams deltas and reports usage', async () => {
    const deltas: string[] = [];
    let usage: { totalTokens: number } | null = null;
    let done = false;

    for await (const evt of streamChat({
      provider: 'openai', model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }]
    })) {
      if (evt.type === 'delta') deltas.push(evt.text);
      if (evt.type === 'usage') usage = evt.usage;
      if (evt.type === 'done') done = true;
    }

    expect(deltas.join('')).toBe('Hello world');
    expect(usage!.totalTokens).toBe(10);
    expect(done).toBe(true);
  });

  it('aggregates a full completion', async () => {
    const result = await complete({
      provider: 'openai', model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }]
    });
    expect(result.text).toBe('Hello world');
    expect(result.usage.promptTokens).toBe(7);
  });

  it('maps a provider 429 to a quota/rate-limit error', async () => {
    failNext = true;
    await expect(async () => {
      for await (const _ of streamChat({
        provider: 'openai', model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'hi' }]
      })) { /* drain */ }
    }).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('requires a configured provider', async () => {
    await expect(async () => {
      for await (const _ of streamChat({
        provider: 'anthropic', model: 'claude-3-5-sonnet-latest',
        messages: [{ role: 'user', content: 'hi' }]
      })) { /* drain */ }
    }).rejects.toMatchObject({ code: 'provider_not_configured' });
  });

  it('rejects empty message lists', async () => {
    expect(() => streamChat({ provider: 'openai', model: 'x', messages: [] })).toThrow();
  });
});

describe('error classification', () => {
  it('maps status codes to actionable codes', () => {
    expect(classifyUpstream(401).code).toBe('invalid_api_key');
    expect(classifyUpstream(402).code).toBe('quota_exceeded');
    expect(classifyUpstream(429).code).toBe('rate_limited');
    expect(classifyUpstream(404).code).toBe('model_not_found');
    expect(classifyUpstream(503).code).toBe('provider_unavailable');
  });

  it('never includes key material in messages', () => {
    for (const status of [401, 403, 429, 500]) {
      expect(classifyUpstream(status).message).not.toMatch(/sk-/);
    }
  });
});
