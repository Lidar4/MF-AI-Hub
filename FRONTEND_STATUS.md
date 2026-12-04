# Frontend Status

## Implemented

- Session bootstrap: loading, signed-out, signed-in and **API-unreachable** states.
- Sign in / sign up with server-reported validation errors.
- Overview with live counts (agents, plugins, tasks, configured providers) and a
  setup notice when no provider key exists.
- Chat: streaming SSE rendering, stop button, conversation list, history reload,
  provider selector for configured providers only.
- Agents: create, enable/disable, delete; instructions and temperature.
- Tasks: create, run, view result or error, delete; status badges.
- Plugins: install from a validated manifest editor, enable/disable, uninstall.
- Usage: request/token/error totals and recent events (empty until real calls).
- Settings: theme and language persistence, provider status, GitHub status,
  account name/password change.

## States handled

Loading spinners, empty states, inline error alerts, disabled buttons while busy,
and setup-required notices. No button is decorative.

## Accessibility

Labelled inputs and selects, `aria-current` navigation, `aria-live` chat log,
`role="switch"` toggles with `aria-checked`, focus-visible outlines, error alerts
with `role="alert"`, and a skip-free but keyboard-navigable layout.

## Not verified here

No real browser session was available. Responsive layout, visual contrast,
screen-reader output and PWA install/offline behaviour were **not** exercised —
jsdom tests cover logic, not paint. See TESTING.md.
