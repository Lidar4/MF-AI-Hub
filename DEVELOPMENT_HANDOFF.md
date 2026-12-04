# Development Handoff

## Repository and branch

- Repository: `Lidar4/MF-AI-Hub`
- Working branch: `feat/frontend-foundation`
- Repository tree and the branch's existing frontend/docs/workflow were inspected. `main` was not modified.

## Current state

React 18 + TypeScript + Vite client-side preview with Overview, Chat, Agents, Plugins, Tasks, Usage, Settings, responsive shell, theme selection, demo interactions, and PWA build configuration. Chat, agents, plugins, tasks, and usage are not connected to real services. No backend, database, authentication, live GitHub integration, executable plugin system, or APK exists. Required docs now include API proposal, plugin development, security, and testing guidance; proposed APIs/contracts are not implemented.

## Work recorded

Stabilization pass on this branch. Existing architecture (React + TypeScript + Vite) and all project files were preserved; no files were deleted.

- Added `package-lock.json` (lockfileVersion 3) and `.gitignore` (`node_modules/`, `dist/`, `dev-dist/`, coverage, env and log files).
- CI now uses `npm ci` with npm caching, a `contents: read` token, and a test step.
- Fixed duplicate React keys in the task board by introducing stable task ids; tasks can now be toggled and added repeatedly.
- Made workspace search filter agents, plugins, tasks, and chat messages; added the `/` focus shortcut and Escape-to-clear.
- Fixed the light theme: sidebar, banner, chat bubbles, category pills, status badges, and icon tiles now use theme tokens instead of hardcoded dark colors.
- Repaired dead controls: Help button, agent `Details` disclosure, language preference feedback, live Overview counters.
- Accessibility: labelled search/compose/selects, keyboard-focusable switches with accessible names, `aria-current`, `aria-live` chat log, focus-visible outlines, Escape-to-close mobile drawer, larger minimum font sizes.
- Made theme and language preferences persist in `localStorage` (surviving reload, with a guarded fallback when storage is blocked) and moved the language note so it only renders on Settings.
- Added Vitest + Testing Library with 15 component tests; enabled `noUnusedLocals`/`noUnusedParameters`.
- Reformatted `src/styles.css` from a minified blob into readable rules without changing its structure.

## Verification

Locally executed here (Node v22.22.3, npm 10.9.8): `npm ci`, `npm test` (15/15), `npm run typecheck`, `npm run build` — all passed.

No real browser or Android device was available. Browser rendering, responsive layout, screen-reader output, PWA installation/offline, and backend/security tests remain **not run**. See [TESTING.md](TESTING.md).

## Next actions

1. Complete browser verification for responsive layout, keyboard/accessibility behavior, PWA installability, and offline behavior, then confirm the updated CI workflow is green on the pushed commit.
2. Address missing requested frontend screens with clear demo/live status and tests.
3. Follow [PROJECT_PLAN.md](PROJECT_PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [SECURITY.md](SECURITY.md). Do not expose provider secrets in browser code.
4. Do not implement unaudited arbitrary plugin execution or claim provider support without a working, tested, officially authorized integration.
5. Keep all work on the feature branch or a new feature branch; do not modify `main`, deploy publicly, purchase services, or change account settings without approval.
