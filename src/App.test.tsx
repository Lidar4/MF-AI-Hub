/**
 * Client tests run against a mocked fetch that mimics the real API contract.
 * Server behaviour itself is covered by the `server` Vitest project against the
 * real handlers and database — these tests cover UI wiring and states.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

type Handler = (url: string, init?: RequestInit) => { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    const key = `${method} ${path}`;
    const handler = handlers[key] ?? handlers[path];
    if (!handler) return json({ error: { code: 'not_found', message: `no mock for ${key}` } }, 404);
    const result = await handler(path, init);
    return json(result.body, result.status ?? 200);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const capabilities = {
  providers: [{
    id: 'openai', label: 'OpenAI', configured: false,
    models: ['gpt-4o-mini'], defaultModel: 'gpt-4o-mini'
  }],
  github: { configured: false },
  plugins: { toolImplementations: ['text_stats'] }
};

const user = { id: 'u1', email: 'a@b.com', displayName: 'Alice', createdAt: '2026-01-01T00:00:00Z' };

const signedIn = (extra: Record<string, Handler> = {}) => mockApi({
  'GET /api/auth/me': () => ({ body: { user } }),
  'GET /api/capabilities': () => ({ body: capabilities }),
  'GET /api/tasks': () => ({ body: { tasks: [] } }),
  'GET /api/agents': () => ({ body: { agents: [] } }),
  'GET /api/plugins': () => ({ body: { plugins: [] } }),
  'GET /api/conversations': () => ({ body: { conversations: [] } }),
  'GET /api/usage': () => ({ body: { totals: { requests: 0, tokens: 0, errors: 0 }, byProvider: [], recent: [] } }),
  'GET /api/github/status': () => ({ body: { configured: false, connected: false, account: null } }),
  ...extra
});

beforeEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('authentication', () => {
  it('shows the sign-in screen when there is no session', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ body: { user: null } }),
      'GET /api/capabilities': () => ({ body: capabilities })
    });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('reports an unreachable API instead of pretending to be signed out', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'API unreachable' })).toBeInTheDocument();
  });

  it('surfaces a server login error', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ body: { user: null } }),
      'GET /api/capabilities': () => ({ body: capabilities }),
      'POST /api/auth/login': () => ({ status: 401, body: { error: { code: 'unauthorized', message: 'Invalid email or password' } } })
    });
    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Welcome back' });
    await userEventSetup.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEventSetup.type(screen.getByLabelText('Password'), 'supersecret123');
    await userEventSetup.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('signs in and renders the workspace', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ body: { user: null } }),
      'GET /api/capabilities': () => ({ body: capabilities }),
      'POST /api/auth/login': () => ({ body: { user } }),
      'GET /api/tasks': () => ({ body: { tasks: [] } }),
      'GET /api/agents': () => ({ body: { agents: [] } }),
      'GET /api/plugins': () => ({ body: { plugins: [] } })
    });
    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Welcome back' });
    await userEventSetup.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEventSetup.type(screen.getByLabelText('Password'), 'supersecret123');
    await userEventSetup.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Hello, Alice.' })).toBeInTheDocument();
  });
});

describe('navigation', () => {
  it('tracks the active page with aria-current', async () => {
    signedIn();
    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    expect(screen.getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');

    await userEventSetup.click(screen.getByRole('button', { name: 'Tasks' }));

    expect(screen.getByRole('button', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });

  it('exposes accessible names on every icon-only control', async () => {
    signedIn();
    render(<App />);
    await screen.findByRole('heading', { name: 'Hello, Alice.' });

    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
  });
});

describe('setup-required states', () => {
  it('tells the user no provider is configured instead of faking a reply', async () => {
    signedIn();
    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    await userEventSetup.click(screen.getByRole('button', { name: 'Chat' }));

    expect(await screen.findByRole('heading', { name: 'No AI provider is configured' })).toBeInTheDocument();
    expect(screen.getByText(/OPENAI_API_KEY/)).toBeInTheDocument();
  });

  it('shows an honest zero for usage', async () => {
    signedIn();
    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    await userEventSetup.click(screen.getByRole('button', { name: 'Usage' }));

    const requests = await screen.findByText('Requests');
    expect(within(requests.closest('.stat-card') as HTMLElement).getByText('0')).toBeInTheDocument();
  });
});

describe('chat streaming', () => {
  it('renders streamed deltas from the server', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"conversation","conversationId":"c1","title":"hi"}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"delta","text":"Hello"}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"delta","text":" there"}\n\n'));
        controller.enqueue(encoder.encode('data: {"type":"done"}\n\n'));
        controller.close();
      }
    });

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/chat')) {
        return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      }
      if (url.endsWith('/api/auth/me')) return json({ user });
      if (url.endsWith('/api/capabilities')) {
        return json({
          providers: [{ id: 'openai', label: 'OpenAI', configured: true, models: ['gpt-4o-mini'], defaultModel: 'gpt-4o-mini' }],
          github: { configured: false },
          plugins: { toolImplementations: ['text_stats'] }
        });
      }
      if (url.endsWith('/api/conversations')) return json({ conversations: [] });
      if (url.includes('/api/conversations/')) {
        // The server persisted the user message before streaming the reply.
        return json({
          conversation: { id: 'c1', title: 'hi', model: 'gpt-4o-mini', provider: 'openai', created_at: '', updated_at: '' },
          messages: [{ id: 'm1', role: 'user', content: 'hi', created_at: '' }]
        });
      }
      if (url.endsWith('/api/tasks')) return json({ tasks: [] });
      if (url.endsWith('/api/agents')) return json({ agents: [] });
      if (url.endsWith('/api/plugins')) return json({ plugins: [] });
      return json({});
    }));

    const userEventSetup = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    await userEventSetup.click(screen.getByRole('button', { name: 'Chat' }));

    const log = await screen.findByRole('log');
    await userEventSetup.type(screen.getByLabelText('Message MF Assistant'), 'hi{Enter}');

    await waitFor(() => expect(within(log).getByText('Hello there')).toBeInTheDocument());
    expect(within(log).getByText('hi')).toBeInTheDocument();
  });
});

describe('preferences', () => {
  it('persists the theme across a reload', async () => {
    signedIn();
    const userEventSetup = userEvent.setup();
    const first = render(<App />);

    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    await userEventSetup.click(screen.getByRole('button', { name: 'Settings' }));
    await userEventSetup.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'Light');
    first.unmount();

    const { container } = render(<App />);
    await screen.findByRole('heading', { name: 'Hello, Alice.' });
    expect(container.querySelector('.app-shell')).toHaveAttribute('data-theme', 'light');
  });

  it('survives blocked storage', async () => {
    signedIn();
    const setItem = window.localStorage.setItem;
    const getItem = window.localStorage.getItem;
    window.localStorage.setItem = () => { throw new Error('quota'); };
    window.localStorage.getItem = () => { throw new Error('disabled'); };
    try {
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'Hello, Alice.' })).toBeInTheDocument();
    } finally {
      window.localStorage.setItem = setItem;
      window.localStorage.getItem = getItem;
    }
  });
});
