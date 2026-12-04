# MF AI Hub

A full-stack AI workspace: chat with streaming responses, configurable agents,
executable tasks, installable plugins, and real usage accounting — backed by a
Node API and a SQLite database.

## What it actually does

- **Chat** — streams replies from a real provider through a server-side adapter
  (OpenAI, OpenRouter or Anthropic). Conversation history is persisted.
- **Agents** — saved instructions, model, temperature and enabled state.
- **Tasks** — create, run, and keep the result or the error. Status is real.
- **Plugins** — validated manifests, permission gating, and a bounded tool-calling
  loop used when running agents.
- **Usage** — request and token counts taken from provider responses. Empty until
  a real call happens.
- **Accounts** — email/password with scrypt hashing and `HttpOnly` cookie sessions.

If no provider key is configured, the app says so and refuses to answer. It never
returns a simulated reply.

## Requirements

- Node.js **22.5+** (uses built-in `node:sqlite`; no native build step)
- One AI provider key (optional — the app runs without one)

## Quick start

```bash
npm ci
npm run build
npm run server          # http://localhost:8787 — app + API
```

Development with hot reload:

```bash
npm run dev:api         # API on :8787
npm run dev             # Vite on :5173, proxies /api
```

Configure with environment variables — see `.env.example`. At minimum set one of
`OPENAI_API_KEY`, `OPENROUTER_API_KEY` or `ANTHROPIC_API_KEY`, and set
`TOKEN_ENCRYPTION_KEY` in production.

## Quality gates

```bash
npm test                # 76 tests (client + server)
npm run typecheck
npm run build
```

## Documentation

- [Architecture](ARCHITECTURE.md) — topology, data model, request flows, trade-offs
- [Deployment](DEPLOYMENT.md) — hosting options, environment, verification
- [Testing](TESTING.md) — what is covered and what was actually executed
- [Security](SECURITY.md) — controls and known gaps
- [Development handoff](DEVELOPMENT_HANDOFF.md) — state and incomplete work
- [API documentation](API_DOCUMENTATION.md)
- [Plugin development](PLUGIN_DEVELOPMENT.md)

## Safety

Never commit provider keys or `.env` files. Keys are read only on the server and
are never exposed to the browser. See [Security](SECURITY.md).
