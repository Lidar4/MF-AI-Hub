# Testing and Verification

## Commands

Requires Node.js 20+ and npm for the current frontend:

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

The current `package.json` defines typecheck and build scripts; it does not define a test runner or frontend automated test suite. The GitHub Actions workflow runs dependency installation, typecheck, and production build.

## Recorded status for this work

GitHub Actions run [47372556501](https://github.com/Lidar4/MF-AI-Hub/actions/runs/47372556501) completed with conclusion `success` on branch `feat/frontend-foundation`, commit `ff216b42ac1c03f64c7ae0aa222ddf996a30d83a`. Its workflow runs `npm install`, `npm run typecheck`, and `npm run build`; these CI steps passed according to the run conclusion.

An earlier run, [47372486586](https://github.com/Lidar4/MF-AI-Hub/actions/runs/47372486586), failed before the checks because setup-node's npm cache expected a dependency lockfile that was absent. That run was on an earlier commit and is not the current branch-head result.

No local shell/browser/device execution was available for this review. Browser tests, API tests, plugin tests, accessibility/security tests, Android checks, and PWA install/offline tests were **not run**. No result should be represented as passing.

## Verification plan

1. Keep dependency installation, typecheck, and production build in CI; consider adding and committing a lockfile for reproducible installs.
2. Add automated component/unit tests for navigation, themes, chat demo boundaries, and task/agent UI state as the corresponding features mature.
3. Add backend tests for schemas, authentication/session lifecycle, authorization, persistence/migrations, safe errors, and API behavior when the backend exists.
4. Add plugin contract tests for manifest validation, least-privilege grants, denial/revocation, isolation, and redacted failures before plugin execution exists.
5. Run dependency and security checks; review test findings rather than treating a clean scanner as a complete audit.
6. Manually check keyboard access, focus, contrast, screen-reader labels, reduced-motion behavior, narrow viewport and Android browser layout.
7. Verify PWA installability and offline fallback on supported secure origins/devices; document browser/device and observed limits.
8. Verify any Android artifact only after an actual build, installation, and artifact inspection. No APK currently exists.

## Reporting rule

For every check, report exact command/device, whether it ran, pass/fail, and relevant limitations. Distinguish source/config inspection from executed tests. Never claim backend/API/plugin/authentication/security integration checks until those systems and their tests exist.
