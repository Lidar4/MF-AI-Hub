# MF AI Hub — Project Plan

## Product direction

A mobile-first workspace for conversations, assistants, plugins, integrations, tasks, and usage monitoring. The product is not complete until implementation and verification are evidenced; a visual preview is not an integration.

## Phase 1 — Repository audit and frontend stabilization

- [x] Inspect feature-branch tree, existing UI, project docs, package scripts, PWA configuration, and workflow.
- [x] Preserve the existing React/Vite preview and its explicit demo-only labeling.
- [x] Record architecture, API/plugin/security/testing boundaries and honest handoff status.
- [x] GitHub Actions dependency installation, TypeScript check, and production build passed on commit `ff216b42ac1c03f64c7ae0aa222ddf996a30d83a` ([workflow run 47372556501](https://github.com/Lidar4/MF-AI-Hub/actions/runs/47372556501)).
- [ ] Verify keyboard/accessibility behavior and responsive layouts in a browser.
- [ ] Test PWA offline behavior and installability, including an Android browser.

Phase 1 remains **in progress** until the manual browser/device checks above are performed.

## Remaining phases

1. [ ] Complete frontend functionality and responsive/accessibility testing. Add missing requested screens (connector manager, task history, GitHub integration, authentication, developer/plugin management) with clear demo/live status.
2. [ ] Backend foundation: FastAPI, typed REST schemas, persistence, SQLite and migration strategy.
3. [ ] Authentication, secure session handling, authorization, and server-side secret configuration.
4. [ ] Provider-independent agent registration, capabilities, availability, configuration, execution history, and errors.
5. [ ] Plugin/connector contracts, registry, permission and lifecycle handling, isolation strategy, and contract tests.
6. [ ] Officially supported GitHub authentication and least-privilege repository/issue/PR workflows.
7. [ ] Optional local AI runtime, availability checks, setup guidance, and transparent service cost/status.
8. [ ] Task routing, progress, failure/fallback policy, and complete context-preserving handoffs.
9. [ ] Real usage data and audit logging with appropriate privacy controls.
10. [ ] PWA verification, then decide and validate an Android packaging strategy only after web stability.
11. [ ] Full automated and manual QA, security review, current documentation, and release preparation.

## Constraints

- Prefer free/open-source services where practical; do not activate paid services or publicly deploy without explicit approval.
- Never expose API keys/tokens in frontend code or source control.
- Use supported authentication; never evade provider authentication, subscription, rate, or usage limits.
- Never represent mock data as a live connection or report unexecuted tests as passed.
- Do not modify `main`; continue on `feat/frontend-foundation` or a separately authorized feature branch.
