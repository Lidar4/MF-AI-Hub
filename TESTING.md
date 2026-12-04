# Testing and Verification

## Commands

Requires Node.js 20+ and npm:

```bash
npm ci            # reproducible install from package-lock.json
npm test          # Vitest + Testing Library component tests
npm run typecheck # tsc --noEmit
npm run build     # typecheck + production Vite build
npm run dev       # local dev server
```

## Automated tests

`src/App.test.tsx` runs under Vitest with jsdom and React Testing Library (`vitest.config.ts`, `src/test/setup.ts`). 15 tests cover:

- Navigation: `aria-current` tracking and accessible names on icon-only controls.
- Task board: adding repeated tasks without duplicate React keys, and toggling completion updating the Overview counter.
- Search: per-page filtering, Escape-to-clear, and the `/` focus shortcut.
- Chat: sending a message and appending it to an `aria-live` log.
- Agents/plugins: switch accessible name and state, plugin install reflected in stats, details disclosure.
- Settings: theme switching, language preference feedback, persistence across a reload, the note staying on the Settings page, and a graceful fallback when `localStorage` throws.

## CI

`.github/workflows/frontend-check.yml` runs on Node 20 with `permissions: contents: read`, npm caching, `npm ci`, `npm test`, `npm run typecheck`, and `npm run build`.

## Recorded status for this work

Locally executed in this environment (Node v22.22.3, npm 10.9.8) against this branch:

| Check | Command | Result |
| --- | --- | --- |
| Lockfile install | `npm ci` | passed (352 packages) |
| Tests | `npm test` | passed, 15/15 |
| Typecheck | `npm run typecheck` | passed |
| Production build | `npm run build` | passed (`dist/` generated, PWA service worker written) |

No browser or Android device was available in this environment, so the following were **not run** and must not be represented as passing: real-browser rendering and responsive layout at multiple viewports, screen-reader output, PWA install/offline behavior, touch/keyboard testing on a device, and visual contrast measurement. The light-theme token fixes and focus styles are source-level changes validated by unit tests and by inspection, not by a browser session.

## Verification plan

1. Run `npm ci && npm test && npm run build` on a clean machine and confirm the CI workflow is green on the pushed commit.
2. Complete manual browser verification: responsive layout at 360/768/1280 px, keyboard tab order, focus visibility, screen-reader labels, light-theme contrast, reduced-motion, and PWA install/offline on a secure origin.
3. Add backend tests for schemas, authentication/session lifecycle, authorization, persistence/migrations, safe errors, and API behavior when the backend exists.
4. Add plugin contract tests for manifest validation, least-privilege grants, denial/revocation, isolation, and redacted failures before plugin execution exists.
5. Run dependency and security checks; review findings rather than treating a clean scanner as a complete audit.
6. Verify any Android artifact only after an actual build, installation, and artifact inspection. No APK currently exists.

## Reporting rule

For every check, report the exact command/device, whether it ran, pass/fail, and relevant limitations. Distinguish source/config inspection from executed tests. Never claim backend/API/plugin/authentication/security integration checks until those systems and their tests exist.
