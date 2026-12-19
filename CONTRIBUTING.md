# Contributing

## Workflow

1. Create a feature branch off `main`.
2. Implement one screen/feature at a time, following the per-screen checklist below.
3. Run the full local check before opening a PR:
   ```bash
   cd backend/api-server && npm run lint && npm run typecheck && npm test
   cd frontend/web-app && npm test && npm run build
   ```
4. Open a PR describing what changed and why. Link the relevant milestone/phase from
   `documentation/architecture/ARCHITECTURE.md`.

## Per-screen/feature checklist

For each new screen or API feature, before marking it done:

1. Business requirement is written down (even briefly, in the PR description).
2. Field definitions and validation rules are explicit.
3. API endpoint(s) specified, including the permission policy.
4. Database objects designed, named per `documentation/database/DATABASE_STANDARDS.md`, and
   shipped as a new migration file (never edit an already-applied migration).
5. Repository interface + PostgreSQL implementation added.
6. Business service implemented; controller stays thin.
7. Angular integration: reusable `shared/components/**` used wherever one already fits, no
   duplicate control introduced.
8. Automated tests added (unit for pure logic, API test for the endpoint, integration test for
   anything touching the database).
9. Module `README.md` updated (responsibilities, dependencies, APIs, database objects, business
   rules).

## Review expectations

A PR is not approved on the strength of a manual demo alone — the checklist above (especially
tests) must be satisfied. See `documentation/development-standards/CODING_STANDARDS.md` for the
layering rules a reviewer will check against, and `AGENTS.md` if the PR was authored with AI
assistance.
