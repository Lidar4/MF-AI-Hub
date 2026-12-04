# MF AI Hub

A mobile-first frontend foundation for a future universal AI workspace.

## Current phase

Frontend-only preview. No real AI provider, backend, database, or external integration is connected. Demo interactions are clearly labeled.

## Requirements

- Node.js 20+
- npm

## Run locally / in Codespaces

```bash
npm install
npm run dev
```

Open the forwarded port shown by Codespaces (Vite defaults to 5173).

## Quality checks

```bash
npm run typecheck
npm run build
```

## PWA

The app includes a web app manifest and service-worker configuration through Vite PWA. Installability depends on browser support and secure hosting.

## Documentation

- [Project plan](PROJECT_PLAN.md)
- [Architecture](ARCHITECTURE.md)
- [Frontend status](FRONTEND_STATUS.md)
- [Development handoff](DEVELOPMENT_HANDOFF.md)

## Important

This is not a native Android APK. It is a responsive web app intended to be installable as a PWA. All AI, agent, plugin and usage data is mock/demo data until a separately reviewed backend phase.