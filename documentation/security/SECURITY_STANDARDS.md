# Security Standards

## Password storage

Argon2id via the `argon2` package (`core/authentication/password-hasher.ts`), tuned in
`config/security.config.ts` (`memoryCost: 19456, timeCost: 2, parallelism: 1` — OWASP's current
baseline recommendation). Passwords are never logged, never stored reversibly, and never
returned by any API response (`PublicUser` excludes `passwordHash` entirely at the model level,
not just at the serialization step).

## Sessions

- Web authentication is cookie + server-side session (`express-session`), **not** a JWT in
  `localStorage`. The session store is PostgreSQL (`connect-pg-simple`), so no Redis dependency
  is needed for this phase.
- Cookie flags: `httpOnly: true`, `secure: true` in production, `sameSite: 'lax'`
  (`config/security.config.ts`).
- `SESSION_SECRET` and `COOKIE_SECRET` are required, non-default, ≥16-character environment
  values — the app refuses to boot otherwise (`config/environment.config.ts`).
- Mobile token-based authentication (short-lived access token + rotating refresh token) is
  deferred until the mobile application milestone; no code in this repository issues JWTs yet.

## Brute-force protection

Two independent layers:

1. **Rate limiting** on `POST /api/v1/auth/login` (`express-rate-limit`), capped by
   `LOGIN_RATE_LIMIT_WINDOW_MS` / `LOGIN_RATE_LIMIT_MAX_ATTEMPTS`.
2. **Per-account lockout**: after `ACCOUNT_LOCKOUT_THRESHOLD` consecutive failed attempts for the
   same account, it is locked for `ACCOUNT_LOCKOUT_DURATION_MS` (`modules/identity/services/auth.service.ts`).
   A successful login resets the counter.

Login failures never reveal whether the email exists — unknown email and wrong password both
return the identical `401 Invalid email or password`.

## Transport and headers

`helmet()` is applied globally; CORS is restricted to `FRONTEND_URL` with `credentials: true`
(required for the session cookie to be sent cross-origin in development, where the frontend and
backend run on different ports). TLS termination is an infrastructure/deployment concern, not
something this application layer implements itself.

## Logging

`core/logging/logger.ts` (Pino) redacts `password`, `passwordHash`, `token`, `accessToken`,
`refreshToken`, and the `cookie`/`authorization` request headers from every log line, including
nested occurrences (`*.password`, `*.passwordHash`).

## Audit trail

Every login success, login failure (with a non-identifying reason code, e.g.
`user_not_found` or a failed-attempt count — never the submitted password), account lockout, and
logout is written to `auth_audit_log` (`actor` = `user_id` when known, `event_type`, IP address,
user agent, timestamp, JSON `metadata`).

## Secrets

No secret or credential is committed to source control. `.env` is git-ignored; `.env.example`
contains only placeholders. Generate real secrets with, e.g.:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
