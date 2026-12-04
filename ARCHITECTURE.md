# Architecture — Frontend Phase

## Current stack
- React 18 + TypeScript
- Vite
- Lucide React icons
- Plain CSS with responsive breakpoints
- Vite PWA plugin

## Runtime model
The current application is a static client-side frontend. UI state is held in React state. No backend requests are made. Demo content is in-memory and resets on reload except for browser-managed PWA assets.

## Main screens
Overview, Chat, Agents, Plugins, Tasks, Usage and Settings.

## Future backend boundary
Future services should be introduced behind typed service interfaces. Do not place provider secrets in browser code. Authentication, provider calls, plugin execution, task orchestration and durable storage belong on a separately secured backend.

## Security principles
- Least privilege for integrations
- Server-side secret storage
- Explicit consent for external actions
- Audit logs for sensitive operations
- Clear separation between demo and live provider status