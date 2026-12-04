/**
 * Provider-independent AI adapter.
 *
 * Everything is server-side: the browser never sees a provider key. Each request
 * is translated into the provider's wire format, and provider failures are mapped
 * to honest, actionable error codes instead of being masked.
 */
import { PROVIDERS, config, type ProviderId } from '../lib/config.ts';
import { HttpError, upstreamFailure } from '../lib/http.ts';

export type ChatRole = 'system' | 'user' | 'assistant';
export type ChatMessage = { role: ChatRole; content: string };

export type CompletionUsage = { promptTokens: number; completionTokens: number; totalTokens: number };

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'usage'; usage: CompletionUsage }
  | { type: 'done' }
  | { type: 'error'; code: string; message: string };

export type ChatRequest = {
  provider: ProviderId;
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
};

export function resolveProvider(id: string): ProviderId {
  if (!(id in PROVIDERS)) throw new HttpError(400, `Unknown provider: ${id}`, 'unknown_provider');
  return id as ProviderId;
}

/** True when a server-side key exists for this provider. */
export function isConfigured(id: ProviderId): boolean {
  return Boolean(config.providerKeys[id]);
}

export function requireConfigured(id: ProviderId): string {
  const key = config.providerKeys[id];
  if (!key) {
    throw new HttpError(
      409,
      `${PROVIDERS[id].label} is not configured on the server. Set ${PROVIDERS[id].keyEnv} in the environment to enable it.`,
      'provider_not_configured'
    );
  }
  return key;
}

/**
 * Maps an upstream HTTP status to a stable, honest code so the UI can tell the
 * user precisely what to fix (key, quota, outage) without exposing key material.
 */
export function classifyUpstream(status: number): { code: string; message: string } {
  switch (status) {
    case 401: return { code: 'invalid_api_key', message: 'The provider rejected the API key. Check the server key configuration.' };
    case 403: return { code: 'forbidden', message: 'The provider denied this request for the configured key.' };
    case 404: return { code: 'model_not_found', message: 'The selected model is not available to this key.' };
    case 402: return { code: 'quota_exceeded', message: 'The provider reports insufficient credit for this key.' };
    case 429: return { code: 'rate_limited', message: 'The provider rate limit or quota was reached. Retry later.' };
    default:
      if (status >= 500) return { code: 'provider_unavailable', message: 'The provider is currently unavailable.' };
      return { code: 'provider_error', message: `The provider returned an unexpected status (${status}).` };
  }
}

type OpenAIChunk = {
  choices?: { delta?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
};

/** Parses a Server-Sent Events byte stream into JSON payloads. */
export async function* sseJson(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const decoder = new TextDecoder();
  let buffer = '';
  const reader = body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try { yield JSON.parse(payload); } catch { /* ignore keep-alive noise */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * OpenAI-compatible streaming (OpenAI, OpenRouter). Both share the
 * /chat/completions shape, so one adapter covers them.
 */
async function* streamOpenAICompatible(req: ChatRequest, key: string): AsyncGenerator<StreamEvent> {
  const provider = PROVIDERS[req.provider];
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      ...(req.provider === 'openrouter' ? { 'HTTP-Referer': 'https://github.com/Lidar4/MF-AI-Hub', 'X-Title': 'MF AI Hub' } : {})
    },
    body: JSON.stringify({
      model: req.model,
      messages: req.messages,
      temperature: req.temperature ?? 0.7,
      max_tokens: req.maxTokens ?? 1024,
      stream: true,
      stream_options: { include_usage: true }
    })
  });

  if (!res.ok || !res.body) {
    const mapped = classifyUpstream(res.status);
    throw upstreamFailure(mapped.message, mapped.code, { status: res.status });
  }

  let total: CompletionUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  for await (const raw of sseJson(res.body)) {
    const chunk = raw as OpenAIChunk;
    const text = chunk.choices?.[0]?.delta?.content;
    if (text) yield { type: 'delta', text };
    if (chunk.usage) {
      total = {
        promptTokens: chunk.usage.prompt_tokens ?? 0,
        completionTokens: chunk.usage.completion_tokens ?? 0,
        totalTokens: chunk.usage.total_tokens ?? 0
      };
    }
  }
  yield { type: 'usage', usage: total };
  yield { type: 'done' };
}

type AnthropicEvent = {
  type: string;
  delta?: { type?: string; text?: string };
  message?: { usage?: { input_tokens?: number; output_tokens?: number } };
  usage?: { input_tokens?: number; output_tokens?: number };
};

/** Anthropic Messages API streams typed events rather than OpenAI chunks. */
async function* streamAnthropic(req: ChatRequest, key: string): AsyncGenerator<StreamEvent> {
  const provider = PROVIDERS.anthropic;
  const system = req.messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const messages = req.messages.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: m.content }));

  const res = await fetch(`${provider.baseUrl}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: req.model,
      ...(system ? { system } : {}),
      messages,
      max_tokens: req.maxTokens ?? 1024,
      temperature: req.temperature ?? 0.7,
      stream: true
    })
  });

  if (!res.ok || !res.body) {
    const mapped = classifyUpstream(res.status);
    throw upstreamFailure(mapped.message, mapped.code, { status: res.status });
  }

  let promptTokens = 0;
  let completionTokens = 0;
  for await (const raw of sseJson(res.body)) {
    const evt = raw as AnthropicEvent;
    if (evt.type === 'content_block_delta' && evt.delta?.text) {
      yield { type: 'delta', text: evt.delta.text };
    }
    if (evt.type === 'message_start' && evt.message?.usage) {
      promptTokens = evt.message.usage.input_tokens ?? 0;
    }
    if (evt.type === 'message_delta' && evt.usage) {
      completionTokens = evt.usage.output_tokens ?? completionTokens;
    }
  }
  yield { type: 'usage', usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens } };
  yield { type: 'done' };
}

/** Single entry point: validates configuration, then dispatches to the adapter. */
export function streamChat(req: ChatRequest): AsyncGenerator<StreamEvent> {
  const key = requireConfigured(req.provider);
  if (req.messages.length === 0) throw new HttpError(400, 'At least one message is required', 'bad_request');
  return req.provider === 'anthropic'
    ? streamAnthropic(req, key)
    : streamOpenAICompatible(req, key);
}

/** Non-streaming helper used by agents and tasks to obtain one complete answer. */
export async function complete(payload: ChatRequest): Promise<{ text: string; usage: CompletionUsage }> {
  let text = '';
  let usage: CompletionUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  for await (const event of streamChat(payload)) {
    if (event.type === 'delta') text += event.text;
    else if (event.type === 'usage') usage = event.usage;
  }
  return { text, usage };
}
