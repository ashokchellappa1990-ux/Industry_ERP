# Database Standards

## Naming conventions

| Database object | Standard | Example |
|---|---|---|
| Table names | `snake_case`, plural | `users`, `auth_audit_log` |
| Column names | `snake_case` | `full_name`, `created_at` |
| Primary key | `id` (UUID, `gen_random_uuid()`) | `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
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

## Future database portability

PostgreSQL is the only supported database today. The repository **interfaces** are the
abstraction boundary; a future MySQL implementation would add
`repositories/implementations/mysql-*.repository.ts` classes behind the same interfaces and its
own `database/mysql/` migration tree — it is not a transparent driver swap, since data types,
JSON handling, generated columns and locking semantics all differ.
