# Security

## Current security posture and limits

MF AI Hub on this branch is a frontend-only preview. It has no authentication, backend authorization, database, secret storage, provider calls, or executable plugin runtime. Demo UI state is not a security control. This document states implementation requirements; it is not a certification or security audit.

## Required controls before live integrations

- Choose a supported authentication method and implement secure session lifecycle, CSRF protections as applicable, and server-side authorization on every resource/action.
- Keep provider and GitHub credentials on the server or an approved secret manager. Never embed credentials in source, Vite `VITE_*` variables, static assets, browser storage, URLs, or logs.
- Validate and bound all user and provider input; use safe output rendering; return non-sensitive errors with correlation IDs.
- Apply least privilege and explicit consent. Separate read from write permissions, validate resource ownership, support revocation, and record sensitive actions in an access-controlled audit log.
- Treat rate limits and authorization failures as real; respect provider policies and do not retry in a way that evades limits.
- Do not execute untrusted plugins in the UI or trusted backend process. Require a reviewed sandbox, isolation, resource/network controls, and security tests before enabling executable plugins.
- Protect database access, apply migrations deliberately, define retention and backup policies, and avoid logging conversation content or secrets unnecessarily.
- Use dependency updates and automated security checks; pin/review dependencies and GitHub Actions permissions and third-party actions.

## Secrets and incident hygiene

If a secret is accidentally committed, remove it from active use by rotating/revoking it first; deleting the visible line alone does not invalidate history. Do not request real credentials in issues, logs, or chat. Establish an incident/reporting process before public integrations are enabled.

## Release gate

A security review must examine authentication and authorization tests, secret handling, CORS/CSRF policy, input validation, dependency/workflow risks, plugin boundaries, audit/retention policy, and failure modes. No security checks or review are claimed as completed merely because these requirements are documented.
