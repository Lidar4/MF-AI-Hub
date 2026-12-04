# Architecture

## Implemented today

- React 18 + TypeScript, built with Vite.
- Lucide React icons and plain responsive CSS.
- The Vite PWA plugin supplies manifest/service-worker build configuration.
- The UI is a static client-side preview. State is held in React and demo content is in-memory; no API requests, backend, or database are present.
- Existing screens are Overview, Chat, Agents, Plugins, Tasks, Usage, and Settings. Their external-service-looking data and interactions are demo-only.

The repository is deliberately not described as having working provider, connector, authentication, or task-orchestration integrations.

## Intended boundaries (not yet implemented)

```text
Browser UI (typed API client; no provider secrets)
              │ REST / JSON, authenticated session
              ▼
FastAPI service ── authorization / validation / audit
       ├── persistence (SQLite initially; migrations to PostgreSQL)
       ├── provider adapters (local or officially supported cloud access)
       ├── agent/task orchestration (explicit authorization and handoff)
       └── connector/plugin registry (declared capabilities, least privilege)
```

The above is a target design, not running software. Detailed proposal: [API_DOCUMENTATION.md](API_DOCUMENTATION.md).

## Backend and provider rules

- Keep provider calls, credentials, authorization decisions, and integration secrets on a trusted backend; never ship secrets in Vite environment variables or browser bundles.
- Define provider-independent interfaces and use official, provider-supported authentication. Do not bypass subscription, rate, or usage restrictions.
- Local runtime connectivity (for example, an Ollama instance) must have explicit status and setup guidance. Do not assume a phone can host a large model.
- Persist conversations, tasks, configuration, and audit events through typed service boundaries; choose SQLite for initial development with a deliberate PostgreSQL migration path.
- A task handoff must retain the objective, repository/branch, completed work, changed files, pending work, errors, tests, and recommended next action.

## Plugin boundary

The UI currently has a mock catalog, not an executable plugin system. Future plugins must declare capabilities, permissions, configuration and authentication needs; require explicit grants; and execute behind a reviewed isolation boundary. Do not load or execute arbitrary plugin code in the browser or core server process. See [PLUGIN_DEVELOPMENT.md](PLUGIN_DEVELOPMENT.md).

## Security principles

Least privilege, supported authentication, server-side secrets, validated inputs, authorization on every sensitive operation, safe errors, rate-limit transparency, and audit events. See [SECURITY.md](SECURITY.md).
