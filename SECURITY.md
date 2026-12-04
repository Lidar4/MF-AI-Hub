# Security

## Implemented controls

| Area | Control |
| --- | --- |
| Passwords | `scrypt` (64-byte key, 16-byte random salt per user), constant-time compare |
| Sessions | Opaque 32-byte random tokens; only SHA-256 hashes stored; `HttpOnly`, `SameSite=Lax`, `Secure` in production |
| Session revocation | Logout revokes the row; password change revokes **all** sessions for the user |
| Authorization | Every user-owned query filters on `user_id`; cross-user access returns 404 (not 403) so ids cannot be probed |
| Token at rest | Third-party OAuth tokens encrypted with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) |
| Input validation | Typed validators for strings, emails, passwords, numbers, enums, booleans; JSON body capped at 256 KB |
| Rate limiting | Login/register 10/min/IP; AI endpoints 20/min/IP (in-process) |
| HTTP headers | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` |
| Path traversal | Static handler normalises and confines paths to `dist/`; traversal attempts return `index.html` |
| Secret exposure | Provider keys read only server-side; `/api/capabilities` reports `configured: true/false`, never values |
| Error surfaces | Unexpected errors log server-side and return a generic message; no stack traces to clients |
| Account enumeration | Login failures are uniform ("Invalid email or password") |

## Verified by tests

`server/tests/` exercises these directly: password hashing and salting, wrong-key
and tampered-ciphertext decryption failures, rate-limit enforcement, cross-user
access denial, forged session rejection, logout invalidation, and validation
bounds. See TESTING.md for the current counts.

## Known gaps (be honest about these)

1. **No email verification or password reset.** Accounts are usable immediately;
   there is no recovery flow. A production system needs both.
2. **No CSRF token.** Mitigated by `SameSite=Lax` + `HttpOnly` + same-origin
   deployment, but a token would be stronger. Not implemented.
3. **In-process rate limiting** resets on restart and is not shared across
   instances. A multi-instance deployment needs a shared store.
4. **No audit log** of security-relevant actions.
5. **GitHub OAuth handshake incomplete** — no `/api/github/callback` route, so a
   user cannot yet complete authorization end to end.
6. **Plugin sandbox is allow-list based**, not an OS-level sandbox. Third-party
   code execution is intentionally *not* supported; only built-in tools run.
7. **No dependency CVE scanning in CI.** Run `npm audit` before releasing.
8. **`node:sqlite` is marked experimental** in Node 22 and may change.

## Handling credentials

- Never commit `.env`; only `.env.example` with placeholders is tracked.
- Provider and OAuth secrets live only in the server environment.
- Logs never print key material; the startup banner prints `configured` / `no key`.
- Rotate any key that is pasted into a chat, ticket, or commit.

## Reporting

Treat this as a development-stage project. Do not expose it to untrusted users
until at least email verification, CSRF tokens and `npm audit` are in place.
