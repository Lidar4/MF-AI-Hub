# Project Plan

## Delivered

| Area | Status |
| --- | --- |
| Authentication (register/login/logout, sessions) | Implemented + tested |
| Database + migrations | Implemented + tested |
| Streaming AI chat with persistence | Implemented + tested against a stub provider |
| Provider adapter (OpenAI, OpenRouter, Anthropic) | Implemented + tested (stub) |
| Agents (instructions, model, temperature, enabled) | Implemented + tested |
| Tasks (create, run, result/error, delete) | Implemented + tested |
| Plugin manifests, permissions, tool loop | Implemented + tested |
| Usage accounting from real responses | Implemented + tested |
| Settings, account, password change | Implemented + tested |
| GitHub: status + repo listing | Partially implemented |

## Next milestones

1. **GitHub OAuth handshake** — authorize + callback routes; store encrypted token;
   add permission checks and a connect UI. Currently the largest functional gap.
2. **Async task execution** — queue + worker so long tasks do not block requests.
3. **Account hardening** — email verification, password reset, CSRF tokens.
4. **Browser QA** — responsive layout, contrast, screen reader, PWA install/offline,
   and a real PNG icon set.
5. **Deployment** — host selection with a persistent volume, then a smoke test from
   a phone.
6. **Operations** — `npm audit` in CI, structured logging, backups.

## Explicitly out of scope for now

- Multi-tenant teams and sharing.
- Arbitrary third-party plugin code execution (needs an OS-level sandbox).
- Paid hosting or managed database services.
