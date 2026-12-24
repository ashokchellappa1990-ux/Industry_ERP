# Database Standards

## Naming conventions

| Database object | Standard | Example |
|---|---|---|
| Table names | `snake_case`, plural | `users`, `auth_audit_log` |
| Column names | `snake_case` | `full_name`, `created_at` |
| Primary key | `id` (`BIGSERIAL`, auto-incrementing) | `id BIGSERIAL PRIMARY KEY` |
| Foreign key column | `<entity>_id` | `user_id` |
| Index | `idx_<table>_<column>` | `idx_auth_audit_log_user_id` |
| Unique constraint/index | `uq_<table>_<column>` | `uq_users_email` |
| Foreign key constraint | `fk_<table>_<reference>` | `fk_auth_audit_log_user` |
| API JSON property | `camelCase` | `isActive`, `createdAt` |

The only sanctioned exception is the `sessions` table, whose `sid`/`sess`/`expire` columns are
fixed by the `connect-pg-simple` session-store contract rather than by this table's own domain
model — documented in the migration file itself.

## Migrations

- Plain, version-controlled `.sql` files in `database/migrations/`, named
  `NNN_description.sql` (zero-padded, sequential).
- Applied by `backend/api-server/src/core/database/migrate.ts` (`npm run migrate`), which tracks
  applied filenames in a `schema_migrations` table and runs each file inside its own transaction.
  Re-running `migrate` is safe — already-applied files are skipped.
- A migration never silently drops data. Destructive changes (column/table removal) must ship as
  their own reviewed migration, not bundled into an additive one.
- `npm run migrate:status` lists applied vs. pending migrations without running anything.
- There is no automated `down`/rollback runner. Rolling back means writing and applying a new
  forward migration that undoes the change (see "Migration rollback guide" below) — never editing
  or deleting an already-applied migration file.

## Migration rollback guide

Because `migrate.ts` only applies forward migrations and records them permanently in
`schema_migrations`, "rolling back" a bad migration in a shared/production database always means
**writing a new migration that reverses it**, not deleting the applied file or editing history.

1. Never delete or edit a migration file that has already run anywhere outside your own machine —
   `schema_migrations` has already recorded it, and other environments will have applied it too.
2. Write a new file, e.g. `011_revert_<what>.sql`, that undoes the change:
   - Reverting an `ALTER TABLE ... ADD COLUMN`: `ALTER TABLE ... DROP COLUMN ...`.
   - Reverting a new table: `DROP TABLE IF EXISTS ... CASCADE` (only if you are certain no
     dependent data must be preserved).
   - Reverting a backfill: restoring the previous value requires the backfill to have kept the old
     value somewhere (it generally doesn't) — treat destructive backfills as one-way and favor
     `ADD COLUMN ... NULL` + dual-write over anything that overwrites data in place.
3. Run `npm run migrate` to apply the reversal like any other migration.
4. If a migration fails partway on a target database (the whole file failed as one transaction,
   so nothing from it was committed), fix the SQL in a **new** file rather than editing the
   failed one — `schema_migrations` never recorded the failed attempt, so the original file will
   be retried verbatim next run if left unedited, which only works if the fix is in the file
   itself for environments that haven't run it yet.
5. For the multi-tenant foundation specifically (migrations `004`–`010`), reversal order matters
   because of foreign keys — reverse them in this order: drop `009`'s composite FK/trigger →
   drop `user_organization_memberships` → drop `user_tenant_memberships` → drop `organizations`
   → drop `tenants` → drop `user_credentials` (restoring `password_hash` to `users` first, if
   still needed) → revert `004`'s `users` column additions. In practice, once `009`/`010` are
   applied in a real environment with live data, reversal is rarely safe or desirable — prefer
   forward-fixing over reversing structural multi-tenant migrations once they hold real rows.

## Repository Pattern

- Every module defines a `repositories/interfaces/*.repository.ts` contract and a
  `repositories/implementations/postgres-*.repository.ts` implementation.
- Repository methods accept/return domain models (`camelCase` TypeScript interfaces in
  `models/*.model.ts`), never raw database rows — the row→model mapping lives inside the
  repository implementation.
- Repositories depend on `core/database/connection/database-client.interface.ts`
  (`DatabaseClient`), not on `pg` directly, so the same repository class works whether it's
  handed the pool-backed `queryExecutor` or a transaction-scoped client from
  `withTransaction()`.

## Transactions

`core/database/transaction/transaction-manager.ts` exposes `withTransaction(work)`:  it opens a
connection, runs `work` with a `DatabaseClient` bound to that connection, commits on success and
rolls back on any thrown error, always releasing the connection. Any operation touching more than
one table as a single unit of work (none yet in this milestone — the login flow's "record login
outcome + write audit log" is intentionally two separate statements, not yet a single
transaction, since a failed audit write should never block a successful login) should use this
helper once that need exists.

## Schema reference: identity and multi-tenant foundation

Applied migrations `001`–`010`. See `documentation/architecture/ARCHITECTURE.md` §5a for the
ER diagram and relationship rationale; this section lists the concrete columns/constraints.

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `username` | VARCHAR NOT NULL | uniqueness via `username_normalized` |
| `username_normalized` | VARCHAR, `GENERATED ALWAYS AS (LOWER(TRIM(username))) STORED` | `uq_users_username_normalized` |
| `email` | VARCHAR, NULL | optional |
| `email_normalized` | VARCHAR, `GENERATED ALWAYS AS (LOWER(TRIM(email))) STORED`, NULL | `uq_users_email_normalized` (partial-safe: NULLs don't collide) |
| `mobile_number` | VARCHAR NOT NULL | `uq_users_mobile_number` |
| `full_name` | VARCHAR NOT NULL | |
| `account_status` | VARCHAR NOT NULL | CHECK IN (`pending_verification`, `active`, `inactive`, `suspended`) |
| `email_verified_at` | TIMESTAMPTZ, NULL | |
| `failed_login_attempts` | INTEGER NOT NULL DEFAULT 0 | |
| `locked_until` | TIMESTAMPTZ, NULL | |
| `last_login_at` | TIMESTAMPTZ, NULL | |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |

No `tenant_id` / `organization_id` column — enforced intentionally (see `ARCHITECTURE.md` §2).

### `user_credentials`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `user_id` | BIGINT NOT NULL | `fk_user_credentials_user` → `users(id)` ON DELETE CASCADE; `uq_user_credentials_user_id` (one row per user) |
| `password_hash` | VARCHAR NOT NULL | Argon2id only |
| `password_changed_at` | TIMESTAMPTZ NOT NULL | |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |

### `tenants`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `tenant_code` | VARCHAR NOT NULL | `uq_tenants_tenant_code` |
| `tenant_name` | VARCHAR NOT NULL | |
| `tenant_status` | VARCHAR NOT NULL | CHECK IN (`active`, `inactive`, `suspended`) |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |

### `organizations`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `tenant_id` | BIGINT NOT NULL | `fk_organizations_tenant` → `tenants(id)` **ON DELETE RESTRICT** |
| `organization_code` | VARCHAR NOT NULL | `uq_organizations_tenant_code` UNIQUE `(tenant_id, organization_code)` — scoped per tenant, not global |
| `organization_name` | VARCHAR NOT NULL | |
| `organization_status` | VARCHAR NOT NULL | CHECK IN (`active`, `inactive`, `suspended`) |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |
| — | index | `idx_organizations_tenant_id` |

### `user_tenant_memberships`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `user_id` | BIGINT NOT NULL | `fk_user_tenant_memberships_user` → `users(id)` ON DELETE CASCADE |
| `tenant_id` | BIGINT NOT NULL | `fk_user_tenant_memberships_tenant` → `tenants(id)` **ON DELETE RESTRICT** |
| `membership_status` | VARCHAR NOT NULL | CHECK IN (`active`, `inactive`, `suspended`) |
| `joined_at` | TIMESTAMPTZ NOT NULL | |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |
| — | unique | `uq_user_tenant_memberships_user_tenant` UNIQUE `(user_id, tenant_id)` — also the target of the composite FK from `user_organization_memberships` |
| — | index | `idx_user_tenant_memberships_tenant_id` |

### `user_organization_memberships`

| Column | Type | Notes |
|---|---|---|
| `id` | BIGSERIAL PK | |
| `user_id` | BIGINT NOT NULL | `fk_user_organization_memberships_user` → `users(id)` ON DELETE CASCADE |
| `organization_id` | BIGINT NOT NULL | `fk_user_organization_memberships_organization` → `organizations(id)` ON DELETE CASCADE |
| `tenant_id` | BIGINT NOT NULL | **denormalized**, auto-set by trigger `sync_user_organization_membership_tenant_id` (`BEFORE INSERT OR UPDATE OF organization_id`) from `organizations.tenant_id` — never set directly by application code |
| `membership_status` | VARCHAR NOT NULL | CHECK IN (`active`, `inactive`, `suspended`) |
| `joined_at` | TIMESTAMPTZ NOT NULL | |
| `created_at`, `updated_at` | TIMESTAMPTZ NOT NULL | |
| — | unique | `uq_user_organization_memberships_user_org` UNIQUE `(user_id, organization_id)` |
| — | composite FK | `fk_user_organization_memberships_tenant_membership` `(user_id, tenant_id)` → `user_tenant_memberships (user_id, tenant_id)` **ON DELETE RESTRICT** — database-enforced guarantee that org membership requires tenant membership |
| — | indexes | `idx_user_organization_memberships_organization_id`, `idx_user_organization_memberships_tenant_id` |

### Migration file list (multi-tenant foundation)

| File | Purpose |
|---|---|
| `004_alter_users_add_identity_columns.sql` | Adds `username`, `mobile_number`, normalized generated columns, `account_status` (backfilled from `is_active`) |
| `005_create_user_credentials_table.sql` | Creates `user_credentials`, migrates `password_hash` out of `users`, drops it from `users` |
| `006_create_tenants_table.sql` | Creates `tenants` |
| `007_create_organizations_table.sql` | Creates `organizations` |
| `008_create_user_tenant_memberships_table.sql` | Creates `user_tenant_memberships` |
| `009_create_user_organization_memberships_table.sql` | Creates `user_organization_memberships`, the sync trigger, and the composite FK |
| `010_drop_users_is_active.sql` | Drops the now-superseded `is_active` boolean |

## Future database portability

PostgreSQL is the only supported database today. The repository **interfaces** are the
abstraction boundary; a future MySQL implementation would add
`repositories/implementations/mysql-*.repository.ts` classes behind the same interfaces and its
own `database/mysql/` migration tree — it is not a transparent driver swap, since data types,
JSON handling, generated columns and locking semantics all differ.
