# MF AI Hub

A mobile-first frontend foundation for a future universal AI workspace.

## Current state

This branch contains a React 18 + TypeScript + Vite frontend preview. The current application is client-only: its chat responses, agents, plugins, tasks, and usage metrics are demo data. There is no backend, authentication, database, connected AI provider, live GitHub integration, or native Android package. A demo button or catalog entry must not be interpreted as a working external integration.

## Requirements and local development

- Node.js 20+
- npm

```bash
npm ci
npm run dev
```

`npm ci` installs from the committed `package-lock.json`, so local and CI installs resolve identically. Open the Vite URL (port 5173 by default). Quality checks:

```bash
npm test
npm run typecheck
npm run build
```

All three run in CI via `.github/workflows/frontend-check.yml` using `npm ci`, npm caching, and a read-only token. See [Testing](TESTING.md) for what has and has not been verified. This does not establish browser, Android, or PWA installation behavior.

## PWA and mobile

The Vite build is configured with a web app manifest and service-worker generation. Installability and offline behavior still require browser/device verification; this is not an APK.

## Project documents

- [Architecture](ARCHITECTURE.md)
- [Project plan](PROJECT_PLAN.md)
- [Frontend status](FRONTEND_STATUS.md)
- [Development handoff](DEVELOPMENT_HANDOFF.md)
- [API documentation and proposed contracts](API_DOCUMENTATION.md)
- [Plugin development and security boundary](PLUGIN_DEVELOPMENT.md)
- [Security](SECURITY.md)
- [Testing and verification](TESTING.md)

## Safety and integration policy

Do not put provider credentials or GitHub tokens in browser code or commit them to the repository. Future connectors must use supported authentication, least privilege, explicit user consent, and server-side secret handling. Do not imply that paid services, account access, deployments, or provider limits have been bypassed. See [Security](SECURITY.md).
