# Identity Module

## Responsibilities

Global user identity and web session authentication: login, logout, and current-session lookup.

This module owns the `users`, `user_credentials`, `sessions` and `auth_audit_log` tables. The
`tenants`, `organizations`, `user_tenant_memberships` and `user_organization_memberships` tables
were originally created here at the schema level only; the write path for them (organization
setup) now lives in the `organization` module - see `src/modules/organization/README.md`. This
module does not own companies, branches or roles — those are introduced in later milestones as
separate modules that reference `users.id`, keeping global user identity independent of tenant
membership.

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

- `users` — global, tenant-agnostic user identity (`001`, extended by `004`, `010`).
- `user_credentials` — Argon2id password hash, one row per user (`005`). Kept separate from
  `users` so a profile read never touches credential data.
- `sessions` — `connect-pg-simple` session store (`002`).
- `auth_audit_log` — authentication security event history (`003`).
- `tenants` (`006`), `organizations` (`007`, extended `015`), `user_tenant_memberships` (`008`),
  `user_organization_memberships` (`009`) — multi-tenant foundation tables, created here but
  written to by the `organization` module's onboarding flow. See
  `documentation/database/DATABASE_STANDARDS.md` for full column/constraint details and
  `documentation/architecture/ARCHITECTURE.md` §5a for the ER diagram.

## Business rules

- Passwords are hashed with Argon2id and live only in `user_credentials`; plaintext passwords are
  never stored or logged. `AuthService.login()` looks the user up by `email_normalized`, then
  separately fetches the credential row — a missing credential row is treated the same as an
  invalid password (generic rejection + `credential_missing` audit event), never surfaced
  differently to the caller.
- After `ACCOUNT_LOCKOUT_THRESHOLD` consecutive failed attempts, the account is locked for
  `ACCOUNT_LOCKOUT_DURATION_MS`.
- Login responses never reveal whether the failure was due to an unknown email or a wrong
  password — both return a generic "Invalid email or password" message.
- Every login success, login failure, lockout and logout is recorded in `auth_audit_log`.
- Organization membership cannot exist without tenant membership: enforced at the database level
  by a composite foreign key on `user_organization_memberships (user_id, tenant_id)` referencing
  `user_tenant_memberships (user_id, tenant_id)`, not only in application code.
