# Plugin Development

## Status

The current Plugins view is a mock/demo catalog. There is no plugin loader, registry service, lifecycle runtime, authentication system, permission enforcement, or sandbox in this repository. Do not install or run third-party plugin code based on the current UI.

## Proposed manifest

Future plugins should be registered as reviewed metadata, not trusted executable code. A manifest should include:

- Stable plugin ID and version, display name, description, maintainer, and source/review provenance.
- Required host API version and declared capabilities.
- Requested permissions with a human-readable purpose and data scope.
- Configuration schema, whether credentials are required, and supported auth flow (never secret values).
- Lifecycle/status metadata, compatibility, and contact/documentation information.

Unknown capabilities or permission requests must fail closed. Changing a plugin's requested permissions requires renewed user consent.

## Proposed interfaces and lifecycle

Keep domain interfaces independent of any vendor implementation. A registry validates metadata; an authorization layer checks user grants per operation; an adapter performs only the granted action. Model lifecycle as reviewed/available → configured → authorized → enabled → disabled/revoked, with failure states and auditable transitions. Provide health/availability checks and safe, redacted errors. These are design requirements, not implemented interfaces.

## Isolation and security requirements

- Do not execute arbitrary plugin JavaScript in the browser or plugin Python in the trusted API process.
- Before any executable plugin support, select and threat-model a sandbox boundary, resource limits, network egress policy, filesystem isolation, timeouts, and process identity. Reject untrusted packages by default.
- Prefer narrow server-side connector operations over arbitrary code execution.
- Store credentials only in an approved server-side secret facility; never put tokens in a manifest, source tree, client bundle, logs, or plugin configuration returned to the browser.
- Require explicit, revocable, least-privilege grants; validate all inputs and outputs; authorize every call; audit sensitive actions.
- Make external side effects explicit to the user and handle retries idempotently where appropriate.

## Example plugin (conceptual only)

A future GitHub connector could declare read-only repository metadata access separately from issue or pull-request write access. Request each capability only when needed and show the exact scope to the user. Authenticate with an officially supported GitHub mechanism; do not request or store a user's raw token in frontend state. No GitHub connector is currently implemented.

## Contract tests before release

Test manifest validation, unknown capability rejection, permission denial, revocation, authentication failure, timeout/rate-limit/error redaction, isolation assumptions, and that unauthorized operations produce no external side effect. Do not claim a plugin is functional until its runtime and tests exist.
