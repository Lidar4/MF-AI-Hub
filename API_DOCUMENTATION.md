# API Documentation

Base URL: same origin as the app. All routes are under `/api`. Requests and
responses are JSON unless noted. Authentication is an `HttpOnly` cookie session.

Errors use a uniform shape:

```json
{ "error": { "code": "bad_request", "message": "password must be at least 10 characters", "details": { "field": "password" } } }
```

| Code | HTTP | Meaning |
| --- | --- | --- |
| `bad_request` | 400 | Validation failed |
| `unauthorized` | 401 | No/expired session, or bad credentials |
| `forbidden` | 403 | Action not permitted (e.g. unsandboxable plugin) |
| `not_found` | 404 | Missing, or not owned by the caller |
| `conflict` | 409 | Duplicate resource |
| `provider_not_configured` | 409 | No server-side key for that provider |
| `rate_limited` | 429 | Too many requests (`Retry-After` set) |
| `payload_too_large` | 413 | Body over 256 KB |
| `provider_unavailable` | 502 | Upstream provider failure |

## System

### `GET /api/health`
Public. `{ status, time, version, database, users }`

### `GET /api/capabilities`
Public. Reports which providers have server-side keys — **never** the keys.

```json
{
  "providers": [{ "id": "openai", "label": "OpenAI", "configured": true, "models": ["gpt-4o-mini"], "defaultModel": "gpt-4o-mini" }],
  "github": { "configured": false },
  "plugins": { "toolImplementations": ["text_stats", "workspace_search"] }
}
```

## Authentication

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `{ email, password, displayName? }` | 201; sets session cookie |
| POST | `/api/auth/login` | `{ email, password }` | 200; sets session cookie |
| POST | `/api/auth/logout` | — | Revokes session, clears cookie |
| GET | `/api/auth/me` | — | `{ user }` or `{ user: null }` |

Password minimum is 10 characters. Rate limited to 10 requests/minute/IP.

## Conversations

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/conversations` | Owned conversations, newest first |
| POST | `/api/conversations` | `{ provider?, model?, title? }` |
| GET | `/api/conversations/:id` | `{ conversation, messages }` |
| DELETE | `/api/conversations/:id` | Cascades to messages |

## Chat (streaming)

`POST /api/chat`

```json
{ "message": "…", "provider": "openai", "model": "gpt-4o-mini", "conversationId": "…?", "temperature": 0.7 }
```

Two possible responses:

**409** when the provider has no key — no fabricated answer:
```json
{ "error": { "code": "provider_not_configured", "message": "OpenAI is not configured on this server. Add OPENAI_API_KEY to enable chat." } }
```

**200** `text/event-stream` otherwise:
```
data: {"type":"conversation","conversationId":"…","title":"…"}
data: {"type":"delta","text":"Hello"}
data: {"type":"usage","usage":{"promptTokens":11,"completionTokens":5,"totalTokens":16}}
data: {"type":"error","code":"rate_limited","message":"…"}   <- possible
data: {"type":"done"}
```
`done` is emitted only after the assistant message and usage row are committed.

## Agents

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/agents` | — |
| POST | `/api/agents` | `{ name, description?, instructions?, provider?, model?, temperature? }` |
| PATCH | `/api/agents/:id` | `{ name?, instructions?, enabled?, temperature? }` |
| DELETE | `/api/agents/:id` | — |

Temperature is `0–2`. Agent `model` is stored as `provider:model`.

## Tasks

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/api/tasks` | — | |
| POST | `/api/tasks` | `{ title, prompt, agentId? }` | Status starts `queued` |
| POST | `/api/tasks/:id/run` | — | Executes; returns task with `succeeded`+`result` or `failed`+`error` |
| DELETE | `/api/tasks/:id` | — | |

Status values: `queued`, `running`, `succeeded`, `failed`, `cancelled`.

## Plugins

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/plugins` | — |
| POST | `/api/plugins` | `{ manifest }` |
| PATCH | `/api/plugins/:id` | `{ enabled?, config? }` |
| DELETE | `/api/plugins/:id` | — |

Manifest validation rejects unknown permissions with **400**. Enabling a plugin
declaring `network` returns **403** (this runtime cannot sandbox it). See
[PLUGIN_DEVELOPMENT.md](PLUGIN_DEVELOPMENT.md).

## Usage

`GET /api/usage` → `{ totals: { requests, tokens, errors }, byProvider: [...], recent: [...] }`

Recorded only from real provider calls. A fresh account reports zeros.

## Account

| Method | Path | Body |
| --- | --- | --- |
| PATCH | `/api/account` | `{ displayName? }` or `{ currentPassword, password }` |
| GET | `/api/sessions` | — |

Changing the password revokes all sessions for the user.

## GitHub

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/github/status` | `{ configured, connected, account }` |
| GET | `/api/github/repos` | 404 when not connected; lists repos from the encrypted token |

**Not implemented:** the OAuth authorize/callback handshake. Until it exists, a
connection cannot be created through the API.
