# Identity Module

## Responsibilities

Global user identity and web session authentication: login, logout, and current-session lookup.

This module owns the `users`, `sessions` and `auth_audit_log` tables. It does not own tenants,
companies, branches or roles — those are introduced in later milestones as separate modules that
reference `users.id`, keeping global user identity independent of tenant membership.

## Dependencies

- `core/database` — connection pool, query executor, transaction manager.
- `core/authentication` — Argon2id password hashing, `express-session` type augmentation.
- `core/validators` — centralized Zod request validation.

## APIs

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | `/api/v1/auth/login` | public (rate-limited) | Authenticate and start a session |
| POST | `/api/v1/auth/logout` | authenticated | Destroy the current session |
| GET | `/api/v1/auth/session` | authenticated | Return the current session user |

## Database objects

- `users` — global user identity (see `database/migrations/001_create_users_table.sql`).
- `sessions` — `connect-pg-simple` session store (see `002_create_sessions_table.sql`).
- `auth_audit_log` — authentication security event history (see `003_create_auth_audit_log_table.sql`).

## Business rules

- Passwords are hashed with Argon2id; plaintext passwords are never stored or logged.
- After `ACCOUNT_LOCKOUT_THRESHOLD` consecutive failed attempts, the account is locked for
  `ACCOUNT_LOCKOUT_DURATION_MS`.
- Login responses never reveal whether the failure was due to an unknown email or a wrong
  password — both return a generic "Invalid email or password" message.
- Every login success, login failure, lockout and logout is recorded in `auth_audit_log`.
