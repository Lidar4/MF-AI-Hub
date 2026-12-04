/**
 * Typed client for the MF AI Hub API.
 *
 * All calls are same-origin by default: the API server also serves the built
 * SPA, and the Vite dev server proxies `/api` in development. Credentials are
 * cookie-based, so no tokens ever live in JavaScript-readable storage.
 */

export type User = { id: string; email: string; displayName: string; createdAt: string };
export type ProviderStatus = {
  id: 'openai' | 'openrouter' | 'anthropic';
  label: string;
  configured: boolean;
  models: string[];
  defaultModel: string;
};
export type Capabilities = {
  providers: ProviderStatus[];
  github: { configured: boolean };
  plugins: { toolImplementations: string[] };
};

export type Conversation = {
  id: string; title: string; model: string; provider: string;
  created_at: string; updated_at: string;
};
export type Message = { id: string; role: 'user' | 'assistant' | 'system'; content: string; created_at: string };

export type Agent = {
  id: string; name: string; description: string; instructions: string;
  model: string; temperature: number; enabled: number;
  created_at?: string; updated_at?: string;
};

export type Task = {
  id: string; agent_id: string | null; title: string; prompt: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  result: string | null; error: string | null; created_at: string; updated_at: string;
};

export type Plugin = {
  id: string; name: string; version: string;
  manifest: { name: string; version: string; description: string; permissions: string[]; tools: { name: string; description: string }[] };
  enabled: boolean; config: Record<string, unknown>; createdAt: string;
};

export type UsageSummary = {
  totals: { requests: number; tokens: number; errors: number };
  byProvider: { provider: string; model: string; requests: number; tokens: number }[];
  recent: { id: string; kind: string; provider: string; model: string; total_tokens: number; ok: number; error_code: string | null; created_at: string }[];
};

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const BASE = import.meta.env.VITE_API_BASE ?? '';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init
  });

  const text = await res.text();
  let payload: unknown = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }

  if (!res.ok) {
    const err = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'error', err?.message ?? `Request failed (${res.status})`);
  }
  return payload as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  capabilities: () => request<Capabilities>('/api/capabilities'),

  me: () => request<{ user: User | null }>('/api/auth/me'),
  register: (email: string, password: string, displayName?: string) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ email, password, displayName })
    }),
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),

  conversations: () => request<{ conversations: Conversation[] }>('/api/conversations'),
  conversation: (id: string) => request<{ conversation: Conversation; messages: Message[] }>(`/api/conversations/${id}`),
  deleteConversation: (id: string) =>
    request<{ ok: true }>(`/api/conversations/${id}`, { method: 'DELETE' }),

  agents: () => request<{ agents: Agent[] }>('/api/agents'),
  createAgent: (body: { name: string; description?: string; instructions?: string; provider?: string; model?: string; temperature?: number }) =>
    request<{ agent: Agent }>('/api/agents', { method: 'POST', body: JSON.stringify(body) }),
  updateAgent: (id: string, body: Partial<{ name: string; instructions: string; enabled: boolean; temperature: number }>) =>
    request<{ agent: Agent }>(`/api/agents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteAgent: (id: string) => request<{ ok: true }>(`/api/agents/${id}`, { method: 'DELETE' }),

  tasks: () => request<{ tasks: Task[] }>('/api/tasks'),
  createTask: (body: { title: string; prompt: string; agentId?: string }) =>
    request<{ task: Task }>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
  runTask: (id: string) => request<{ task: Task }>(`/api/tasks/${id}/run`, { method: 'POST' }),
  deleteTask: (id: string) => request<{ ok: true }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  plugins: () => request<{ plugins: Plugin[] }>('/api/plugins'),
  installPlugin: (manifest: unknown) =>
    request<{ plugin: Plugin }>('/api/plugins', { method: 'POST', body: JSON.stringify({ manifest }) }),
  updatePlugin: (id: string, body: { enabled?: boolean; config?: Record<string, unknown> }) =>
    request<{ plugins: Plugin[] }>(`/api/plugins/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  uninstallPlugin: (id: string) => request<{ ok: true }>(`/api/plugins/${id}`, { method: 'DELETE' }),

  usage: () => request<UsageSummary>('/api/usage'),
  githubStatus: () => request<{ configured: boolean; connected: boolean; account: { login: string; scopes: string } | null }>('/api/github/status'),
  githubRepos: () => request<{ repos: { fullName: string; private: boolean; defaultBranch: string; url: string }[] }>('/api/github/repos'),

  updateAccount: (body: { displayName?: string; currentPassword?: string; password?: string }) =>
    request<{ user: User }>('/api/account', { method: 'PATCH', body: JSON.stringify(body) })
};

export type StreamEvent =
  | { type: 'conversation'; conversationId: string; title: string }
  | { type: 'delta'; text: string }
  | { type: 'usage'; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }
  | { type: 'done' }
  | { type: 'error'; code: string; message: string };

/**
 * Streams a chat reply. Returns an abort handle so the UI can stop generation.
 * Errors surface as an `error` event rather than throwing mid-stream.
 */
export function streamChat(
  body: { message: string; provider: string; model?: string; conversationId?: string; temperature?: number },
  onEvent: (event: StreamEvent) => void
): { abort: () => void; done: Promise<void> } {
  const controller = new AbortController();

  const done = (async () => {
    try {
      const res = await fetch(`${BASE}/api/chat`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!res.ok || !res.body) {
        const payload = await res.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
        onEvent({
          type: 'error',
          code: payload?.error?.code ?? 'error',
          message: payload?.error?.message ?? `Request failed (${res.status})`
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done: finished, value } = await reader.read();
        if (finished) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary: number;
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const line = frame.split('\n').find(l => l.startsWith('data:'));
          if (!line) continue;
          try { onEvent(JSON.parse(line.slice(5).trim()) as StreamEvent); } catch { /* ignore keep-alive */ }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      onEvent({ type: 'error', code: 'network_error', message: (err as Error).message });
    }
  })();

  return { abort: () => controller.abort(), done };
}
