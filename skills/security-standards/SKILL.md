# Security Standards (Practical Guide)

## 1. Purpose and scope

The checklist to run through for any change touching authentication, sessions, passwords, or
anything else security-sensitive. Full rationale: `documentation/security/SECURITY_STANDARDS.md`.

## 2. Mandatory technology standards

Argon2id for passwords, server-side sessions in PostgreSQL via `connect-pg-simple`, Zod
validation on every input, Pino structured logging with redaction, Helmet + scoped CORS.

## 3. Folder structure

```text
core/authentication/   password-hasher.ts, session.types.ts (express-session augmentation)
core/middleware/        error-handler.ts, require-session.ts, request-context.ts
config/security.config.ts   session/cookie/rate-limit/lockout/argon2 tuning, read from env
```

## 4. Naming conventions

Environment variables for anything secret are UPPER_SNAKE_CASE and end in `_SECRET`/`_PASSWORD`
(`SESSION_SECRET`, `COOKIE_SECRET`, `DATABASE_PASSWORD`) so they're easy to grep for when
auditing what must never be logged or committed.

## 5. Coding patterns

- Hash with `hashPassword()`, verify with `verifyPassword()` — both in
  `core/authentication/password-hasher.ts`. Never call `argon2` directly elsewhere.
- Guard a route with `requireSession` (`core/middleware/require-session.ts`) rather than checking
  `req.session.userId` inline in a controller.
- Any new `AppError` subclass (`core/exceptions/app-error.ts`) that represents an auth failure
  should default to a generic, non-enumerating message (see `InvalidCredentialsError`) unless the
  distinction is itself not sensitive (e.g. `AccountLockedError` is fine to be specific — the
  user already knows their own email).

## 6. Security requirements (checklist)

- [ ] Does this log anything that should be redacted? If it's a new field name carrying a
      secret, add it to `REDACT_PATHS` in `core/logging/logger.ts`.
- [ ] Does a new failure path reveal whether an email/account exists? It shouldn't.
- [ ] Does a new endpoint that can be brute-forced have a rate limiter?
- [ ] Is every new `.env` variable that's a secret validated as required and length-checked in
      `config/environment.config.ts` (so the app fails fast on boot rather than running insecurely)?
- [ ] Does a new cookie set `httpOnly`, and `secure` in production?

## 7. Testing requirements

For any lockout/rate-limit logic, write the test that actually drives the failure count past the
threshold and asserts the resulting state (see "locks the account after repeated failed
attempts" in `tests/integration/auth-login.test.ts`) — don't just unit-test the happy path.

## 8. Common mistakes

- Logging `req.body` wholesale "for debugging" on an auth endpoint — this bypasses the logger's
  redaction, which only knows about specific field names, not raw bodies.
- Returning a different error message/status for "user not found" vs. "wrong password."
- Weakening Argon2 parameters for "faster local dev" in checked-in config rather than only in a
  local, git-ignored `.env`.

## 9. Code example

`src/modules/identity/services/auth.service.ts` for the full lockout/audit-logging pattern;
`src/core/logging/logger.ts` for redaction.
