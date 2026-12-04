# Testing and Verification

## Commands

```bash
npm ci            # reproducible install
npm test          # 76 tests: client (jsdom) + server (real handlers, real DB)
npm run typecheck # tsc --noEmit
npm run build     # typecheck + production Vite build
npm run migrate   # apply database migrations
npm run dev       # Vite dev server (proxies /api to :8787)
npm run server    # API server (:8787) serving dist/ and the API
```

Two Vitest projects run from one config (`vitest.config.ts`):

- **client** — React component tests in jsdom against a mocked `fetch` that
  mirrors the real API contract.
- **server** — API, auth, security, plugin, adapter and migration tests against
  **real** request handlers, a **real** in-memory SQLite database and a local
  SSE stub provider. No backend mocks.

## What is covered

| Suite | Focus |
| --- | --- |
| `server/tests/auth.test.ts` | Register/login validation, session lifecycle, logout, forged cookies, cross-user isolation |
| `server/tests/api.test.ts` | Health, capabilities, route normalisation, agents, tasks, chat refusal, usage, account, GitHub states |
| `server/tests/plugins.test.ts` | Manifest validation, lifecycle, permission rejection, network-permission refusal, user isolation |
| `server/tests/security.test.ts` | scrypt hashing/salting, AES-GCM round-trip/tamper, session token hashing, rate limiting, validators, body limits |
| `server/tests/ai-adapter.test.ts` | Real SSE streaming, usage aggregation, 429 mapping, unconfigured-provider refusal |
| `server/tests/migrations.test.ts` | Full schema, idempotency, foreign-key cascade, enum/unique constraints |
| `src/App.test.tsx` | Sign-in flow, API-unreachable state, navigation, setup-required states, SSE rendering, preference persistence |

## Actually executed (this environment)

Node v22.22.3, npm 10.9.8.

| Check | Result |
| --- | --- |
| `npm ci` | passed (451 packages) |
| `npm test` | **76/76 passed** |
| `npm run typecheck` | passed |
| `npm run build` | passed (`dist/` + service worker) |
| Live API smoke test | register, login, agent/task/plugin CRUD, SSE chat against a stub provider, persistence verified in SQLite |
| Path traversal probe | blocked — returns `index.html`, never file contents |

## Not verified

- **No real browser session here.** jsdom covers logic, not layout or paint.
  Responsive layout, contrast, screen-reader output and PWA install/offline were
  **not** exercised.
- **No real provider key.** Streaming was validated against a local
  OpenAI-compatible stub. Behaviour against live OpenAI/OpenRouter/Anthropic
  endpoints is unverified in this environment.
- **No deployment smoke test** — outbound network to hosting platforms is blocked
  here (see the delivery report).

## Reporting rule

Report the exact command, whether it ran, and the result. Never claim a browser,
device, live-provider or deployment check that did not actually execute.
