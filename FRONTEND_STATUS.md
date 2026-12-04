# Frontend Status

## Implemented in source

- React + TypeScript + Vite application shell with responsive desktop/mobile navigation.
- Overview, Chat, Agents, Plugins, Tasks, Usage, and Settings views.
- Local demo interactions with visible preview/demo language.
- Dark/light theme selection, with theme tokens driving the sidebar, banner, chat bubbles, category pills, and status badges so the light theme is legible throughout.
- Working workspace search across agents, plugins, tasks, and chat messages, plus the `/` focus shortcut and Escape-to-clear.
- Task board with stable ids: tasks can be added repeatedly and toggled complete; Overview stats derive from live state.
- Accessible controls: labelled search/compose/selects, labelled and keyboard-focusable switches, `aria-current` navigation, `aria-live` chat log, focus-visible styling, Escape-to-close mobile drawer.
- Vite PWA manifest and service-worker build configuration.
- Theme and language preferences persist in `localStorage` and survive a reload, with a no-op fallback if storage is blocked.
- Vitest + Testing Library suite (15 tests) and a workflow that runs `npm ci`, tests, typecheck, and production build on the feature branch and PRs targeting main.

## Verification status

Locally executed in this environment (Node v22.22.3, npm 10.9.8): `npm ci` (352 packages), `npm test` (15/15 passed), `npm run typecheck` (passed), `npm run build` (passed). The CI workflow was updated to use `npm ci` with npm caching and now runs the test suite as well; its result on the pushed commit should be confirmed on the Actions tab.

No real-browser session, mobile-device check, screen-reader pass, offline test, or PWA installation test was executed in this environment. See [TESTING.md](TESTING.md).

## Limitations

- Chat replies are simulated; no AI provider or model runtime is connected.
- Agent, plugin, task, and usage data are illustrative/local demo state.
- No backend, API, authentication, database, secure configuration, live GitHub integration, or native APK exists.
- Requested connector manager, task history, GitHub, authentication, and developer/plugin-management screens are not yet implemented as separate functional screens.
- The current service worker/PWA build configuration is not evidence that offline use or installation works on a target device.
- Google Fonts requires network access; a system font stack is the fallback.
- The PWA manifest ships a single SVG icon marked `purpose: 'any'`; PNG maskable icons for older Android/iOS are still missing.

## Next step

Complete browser verification for responsive layout, keyboard/accessibility behavior, PWA installability, and offline behavior. Then address the missing requested frontend screens before implementing live integrations.
