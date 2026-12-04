# Architecture

MF AI Hub is a full-stack workspace: a React SPA backed by a Node HTTP API and a
SQLite database, with server-side AI provider adapters.

## Runtime topology

A single Node process serves both surfaces on one origin:

```
GET /            -> dist/index.html (SPA shell)
GET /assets/*    -> hashed static assets (immutable caching)
GET|POST /api/*  -> JSON API + SSE streaming
```

Same-origin avoids CORS entirely in production. Cookie sessions are `HttpOnly`,
so no token is ever reachable from JavaScript.

In development, Vite serves the SPA on `:5173` and proxies `/api` to the API
server on `:8787`, preserving the same-origin cookie behaviour.

## Source layout

```
server/
  index.ts            HTTP server: CORS, security headers, routing, static SPA
  db/index.ts         SQLite open + versioned migrations
  lib/config.ts       Environment config, provider registry, key status
  lib/http.ts         JSON helpers, cookie helpers, validation primitives
  lib/crypto.ts       scrypt password hashing, token hashing, AES-256-GCM
  lib/auth.ts         Session lifecycle and requireUser
  lib/ratelimit.ts    Fixed-window in-process limiter
  services/ai.ts      Provider adapters + SSE parsing + error classification
  services/plugins.ts Manifest validation, permission gating, tool loop
  routes/api.ts       Route table (auth, chat, agents, tasks, plugins, usage)
  tests/              API, auth, security, plugin, adapter, migration tests
src/
  App.tsx             Session bootstrap, navigation, layout
  lib/api.ts          Typed client + SSE reader
  components/         AuthScreen, ChatPanel, OverviewPanel, SettingsPanel,
                      WorkspacePanels (Agents/Tasks/Plugins/Usage)
```

## Data model

| Table | Purpose |
| --- | --- |
| `users` | Account, scrypt password hash + per-user salt |
| `sessions` | Opaque session tokens (only SHA-256 hashes stored) |
| `conversations` / `messages` | Chat history per user |
| `agents` | Named instruction sets with model + temperature |
| `tasks` | Queued work with status, result and error |
| `plugins` | Installed manifests, enabled flag, config |
| `connections` | Third-party OAuth tokens, AES-256-GCM encrypted |
| `usage_events` | Per-call provider/model/token records |

Every user-owned table carries `user_id`, and every query filters on it.

## Request flow: streaming chat

1. `POST /api/chat` validates input and requires a session.
2. If the provider has no server-side key → **409 `provider_not_configured`**. No fabricated reply.
3. The user message is persisted, then the provider request is opened server-side.
4. Provider SSE is parsed and re-emitted to the browser as `delta` / `usage` events.
5. On completion the assistant message is committed, **then** `done` is sent — so a
   client that reloads history on `done` cannot miss the reply.
6. A `usage_events` row records tokens and success/failure.

## Provider abstraction

`services/ai.ts` exposes one `streamChat()` entry point. Two adapter shapes cover
all three providers: OpenAI and OpenRouter share `/chat/completions`; Anthropic
uses `/messages` with typed events. Both normalise to the same event stream, so
the UI is provider-agnostic. Upstream status codes map to stable codes
(`invalid_api_key`, `quota_exceeded`, `rate_limited`, `provider_unavailable`).

## Plugin model

Manifests are validated against a fixed permission allow-list. Tools are
implemented server-side; the model proposes `{"tool": ..., "input": ...}` and a
**bounded** loop (max 4 steps) executes it. Plugins receive no network access,
filesystem, or provider keys. A manifest declaring `network` is rejected at
enable time because this runtime cannot sandbox it.

## Deliberate trade-offs

- **SQLite over Postgres** — no external service or credentials; sufficient for a
  single-instance deployment. A multi-instance deployment would need Postgres.
- **In-process rate limiting** — no Redis dependency; counters are per-process.
- **Synchronous task execution** — tasks run inline on request. A queue/worker is
  the correct next step for long jobs; it is not implemented.
- **No GitHub OAuth callback route yet** — status and repo-listing endpoints exist
  and read encrypted tokens, but the authorize/callback handshake is unfinished
  (see DEVELOPMENT_HANDOFF.md).
