# Deployment

The application is a **single Node.js process** that serves both the API (`/api/*`)
and the built SPA (`dist/`) on one origin. That keeps cookies `HttpOnly` +
`SameSite=Lax` without CORS complexity, and needs only one writable directory for
the SQLite database.

```
browser ──HTTPS──> node server/index.ts ──> SQLite (data/mf-ai-hub.db)
                          │
                          └──> provider APIs (OpenAI / OpenRouter / Anthropic)
```

## Requirements

- Node.js **22.5+** (uses the built-in `node:sqlite` module; no native build step)
- A writable directory for the database file
- One AI provider key (optional — the UI runs and reports "not configured" without one)

## Build and run

```bash
npm ci
npm run build          # typecheck + Vite production build -> dist/
npm run migrate        # apply database migrations (also runs automatically on boot)
NODE_ENV=production \
  TOKEN_ENCRYPTION_KEY=<64 hex chars> \
  ALLOWED_ORIGINS=https://your-domain \
  OPENAI_API_KEY=<key> \
  PORT=8787 \
  node server/index.ts
```

Health check: `GET /api/health` returns `{"status":"ok","database":"ok"}`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | no (8787) | HTTP port |
| `DATABASE_PATH` | no (`data/mf-ai-hub.db`) | SQLite file location |
| `ALLOWED_ORIGINS` | in production | Comma-separated browser origins |
| `TOKEN_ENCRYPTION_KEY` | **in production** | 32-byte hex key for encrypting stored GitHub tokens |
| `SESSION_TTL_HOURS` | no (168) | Session lifetime |
| `OPENAI_API_KEY` / `OPENROUTER_API_KEY` / `ANTHROPIC_API_KEY` | one to enable AI | Server-side provider keys |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | optional | GitHub OAuth |
| `OPENAI_BASE_URL` (etc.) | optional | Self-hosted OpenAI-compatible endpoint |

See `.env.example` for a complete template. Never commit a populated `.env`.

## Hosting options (free tiers)

Any host offering a **persistent Node process with a writable disk** works.
Serverless/edge platforms are a poor fit because the SQLite file needs durable
storage. Verify current free-tier terms yourself before relying on them — limits
change and this repository does not guarantee any third party's pricing.

| Platform | Fits because | Watch out for |
| --- | --- | --- |
| Render (free web service) | Node runtime, persistent disk add-on | Free instances sleep; disk may be paid |
| Fly.io | Volumes for SQLite, Docker support | Free allowance changes over time |
| Railway | Simple Node deploy + volumes | Trial credits expire |
| A VPS / your own server | Full control, durable disk | You manage TLS and updates |

**Do not** put the SQLite file on an ephemeral filesystem — data is lost on
redeploy. Mount a volume and point `DATABASE_PATH` at it.

## Database

Migrations run automatically at startup and are tracked in `schema_migrations`.
To apply them without starting the server:

```bash
npm run migrate
```

Back up by copying the database file while the server is stopped (or use
`sqlite3 data/mf-ai-hub.db ".backup backup.db"`).

## Verifying a deployment

1. `curl https://your-domain/api/health` → `status: ok`.
2. Load the site, register an account, sign in.
3. Check **Settings → AI providers** reflects the keys you set.
4. Send a chat message; confirm deltas stream and the conversation persists across reload.
5. Confirm **Usage** increments only after real provider calls.

## What this repository does *not* deploy for you

The build and tests run offline. Publishing to a host requires account access to
that host, which must be authorized by you. No credentials belong in this repo.
