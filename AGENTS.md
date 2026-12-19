# Instructions for AI Coding Assistants

This file governs any AI assistant (Claude, Copilot, etc.) working in this repository. These
rules are not optional style preferences — they encode decisions already made in
`documentation/architecture/ARCHITECTURE.md` and must not be silently re-litigated.

## Hard rules

1. No hardcoded business logic in the frontend. Financial calculations, stock/availability
   checks, approval rules and authoritative validation belong in backend services.
2. No SQL inside controllers. SQL text lives in `queries/*.queries.ts`; it is executed only from
   a `repositories/implementations/*.ts` class.
3. No unparameterized SQL, ever — `$1, $2, ...` placeholders only, including for dynamic
   `ORDER BY`/column names, which must go through a strict allowlist rather than string
   interpolation.
4. No bypassing API authorization. A frontend route guard or hidden menu item is UX only; the
   backend must independently deny access by default.
5. No direct database writes across module boundaries — a module calls another module's service,
   not its repository.
6. No duplicate reusable UI controls — check `frontend/web-app/src/app/shared/components/**`
   before adding a new button/input/etc.
7. No ORM. Direct parameterized SQL through `pg` + the Repository Pattern is the only sanctioned
   data-access approach in this repository.
8. No new database table for a module/milestone that hasn't actually started. Don't pre-create
   tenants, companies, roles, etc. ahead of their own milestone.
9. No secrets, credentials or real `.env` values committed to source control.
10. Don't claim a feature works from a manual demo alone — add the test, run it, and only then
    report the task as done. If you could not run something (e.g. no reachable database), say so
    explicitly rather than asserting success.
11. Keep naming consistent with `documentation/database/DATABASE_STANDARDS.md` and spell-check
    every user-facing label, API name and documentation line you write.
12. Any deviation from the approved architecture (even something as small as a changed port) must
    be documented — see "Known deviations" in `documentation/architecture/ARCHITECTURE.md` for the
    expected format — not silently introduced.

## Before changing the architecture

If a task seems to require an architecture change (a new top-level dependency, a different
database strategy, dropping the Repository Pattern, etc.), stop and flag it rather than making
the change unilaterally — these decisions were made deliberately and are recorded in
`documentation/architecture/ARCHITECTURE.md`.
