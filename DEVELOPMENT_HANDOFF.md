# Development Handoff

## Repository and branch

- Repository: `Lidar4/MF-AI-Hub`
- Branch: `feat/frontend-foundation`
- `main` is untouched.

## Current state

A full-stack application, not a UI mockup:

- React 18 + TypeScript + Vite SPA with session bootstrap, navigation, dark/light themes.
- Node HTTP API (`server/`) with cookie sessions, scrypt password hashing, rate limiting.
- SQLite persistence via `node:sqlite` with versioned migrations.
- Real streaming AI chat through server-side provider adapters (OpenAI, OpenRouter, Anthropic).
- Agents with instructions/model/temperature; tasks with execution, results and errors.
- Plugin manifests with validation, permission gating and a bounded tool-calling loop.
- Usage accounting from actual provider responses; GitHub status/repo endpoints.

Everything degrades honestly: with no provider key the chat and task endpoints
return a `409 provider_not_configured` error naming the missing variable, and the
UI shows a setup notice instead of a simulated answer.

## Build and run

```bash
npm ci
npm run build
npm run server        # http://localhost:8787 serves the app and the API
```

Development: `npm run dev` (Vite, proxies `/api`) plus `npm run dev:api`.

## Verification

Executed here with Node v22.22.3 / npm 10.9.8: `npm ci`, `npm test` (76/76),
`npm run typecheck`, `npm run build`, plus a live API smoke test covering auth,
CRUD, SSE streaming against a stub provider and SQLite persistence.

Not verified: real browsers, real provider endpoints, and deployment — see
TESTING.md and the delivery report.

## Incomplete work, in priority order

1. **GitHub OAuth handshake.** `GET /api/github/status` and `/api/github/repos`
   exist and read encrypted tokens, but there is no `/api/github/authorize` or
   `/api/github/callback` route, so a user cannot complete the flow. This is the
   single largest functional gap.
2. **Email verification and password reset.** No recovery path exists today.
3. **Async task queue.** Tasks execute inline during the request; long jobs need a
   worker and a durable queue.
4. **CSRF tokens.** Currently mitigated by `SameSite=Lax` + same-origin only.
5. **Browser/device QA and PWA icon set** (single SVG icon; no PNG maskables).
6. **`npm audit` in CI**, plus Node 20 → 22 action runner updates.

## Constraints respected

- No secrets, no `.env` files with credentials, no paid services.
- No fabricated AI responses, usage figures, or connection states.
- No merge to `main`, no force-push, no deployment that was not verified.
