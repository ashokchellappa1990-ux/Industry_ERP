# Database Development

## 1. Purpose and scope

How to add or change database schema and data-access code. Full naming/migration/repository
rules are in `documentation/database/DATABASE_STANDARDS.md`; this is the practical "how do I do
the next one" guide.

## 2. Mandatory technology standards

PostgreSQL, `pg` driver, direct parameterized SQL, Repository Pattern. No ORM. No ad-hoc scripts
that mutate schema outside the migration runner.

## 3. Folder structure

```text
database/
├── migrations/     001_description.sql, 002_description.sql, ...  (applies to every environment)
├── seeds/          optional, non-production sample/reference data
└── documentation/  schema notes that don't fit a migration's own comments
```

The backend's module-level `queries/` and `repositories/` folders (see
`skills/backend-development/SKILL.md`) are where that SQL gets executed from application code.

## 4. Naming conventions

Table/column: `snake_case`. Primary key: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`.
Foreign key column: `<entity>_id`. Index: `idx_<table>_<column>`. Unique index/constraint:
`uq_<table>_<column>`. Foreign key constraint: `fk_<table>_<reference>`. Full table in
`documentation/database/DATABASE_STANDARDS.md`.

## 5. Writing a migration

1. Create `database/migrations/NNN_description.sql` with the next sequential number.
2. Write plain DDL — `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE ... ADD CONSTRAINT`. One
   logical change per file.
3. Add a `COMMENT ON TABLE ...` for anything non-obvious (see `001_create_users_table.sql` for
   why `users` has no `tenant_id`, or `002_create_sessions_table.sql` for why that table breaks
   the usual naming convention).
4. Run `npm run migrate` (from `backend/api-server`) to apply it; `npm run migrate:status` to
   check what's pending. Never hand-edit a migration that has already been applied anywhere —
   ship a new migration instead.

## 6. Repository pattern recap

- Interface in `repositories/interfaces/<entity>.repository.ts` — what the service is allowed to
  do.
- Implementation in `repositories/implementations/postgres-<entity>.repository.ts` — how it's
  actually done against PostgreSQL, including the row→domain-model mapping.
- SQL text in `queries/<entity>.queries.ts`, referenced by the implementation, never inlined.
- The implementation takes a `DatabaseClient` in its constructor (not `pg.Pool` directly), so the
  exact same class works inside `withTransaction()` or against the default pooled executor.

## 7. Security requirements

Every parameter is passed positionally (`$1, $2, ...`) — never string-interpolated. A dynamic
`ORDER BY` column or sort direction must be checked against a hardcoded allowlist before being
placed in the query text (there is no parameter placeholder for identifiers in PostgreSQL).

## 8. Testing requirements

An integration test that needs real data (see `tests/integration/auth-login.test.ts`) must:
check `checkDatabaseHealth()` in `beforeAll`, create the fixture row(s) it needs, clean them up
in `afterAll`, and have every assertion return early (not fail) when the database was
unreachable — so the suite is informative in a dev environment without PostgreSQL configured
yet, without masking a real regression when it is.

## 9. Common mistakes

- Forgetting the unique index needs to match the exact expression used later in
  `ON CONFLICT (...)` (e.g. `uq_users_email` is `LOWER(email)`, so upserts must say
  `ON CONFLICT (LOWER(email))`, not `ON CONFLICT (email)`).
- Mixing `TIMESTAMP` and `TIMESTAMPTZ` — this platform standardizes on `TIMESTAMPTZ` everywhere.
- Adding a column for a feature that hasn't started yet "to save a migration later." Don't — add
  it in the migration that actually introduces the feature.

## 10. Code example

`database/migrations/001_create_users_table.sql` through `003_create_auth_audit_log_table.sql`,
and `backend/api-server/src/modules/identity/repositories/implementations/postgres-user.repository.ts`
for the full interface → implementation → query pattern.
