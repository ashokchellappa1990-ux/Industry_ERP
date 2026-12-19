# ERP Platform

A generic, multi-tenant, multi-industry Enterprise Resource Planning platform foundation.

This repository currently implements **Milestone 1**: the project foundation, the enterprise UI
design system, and the Login / authentication module. It does not yet implement tenants,
companies, branches, registration, or any ERP business module — see
[`documentation/architecture/ARCHITECTURE.md`](documentation/architecture/ARCHITECTURE.md) for
the full roadmap.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Angular 22, TypeScript, Bootstrap 5, SCSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL, direct parameterized SQL via `pg`, Repository Pattern (no ORM) |
| Auth | Argon2id password hashing, server-side sessions (`express-session` + `connect-pg-simple`) |
| API docs | OpenAPI 3 / Swagger UI |

## Prerequisites

- Node.js 20+ (developed and tested with Node 24)
- PostgreSQL 13+ (developed and tested with PostgreSQL 19)
- npm 10+

## Repository layout

```text
erp-platform/
├── frontend/web-app/        Angular 22 application
├── backend/api-server/      Express + TypeScript API
├── database/migrations/     Version-controlled SQL migrations (shared by all environments)
├── database/seeds/          Optional dev/test seed data (none committed; see backend seed script)
├── documentation/           Architecture, standards and policy documents
├── skills/                  Practical how-to guides for each development area
└── infrastructure/          Docker, environment and deployment assets
```

## Quick start

### 1. Database

PostgreSQL must be reachable before the backend can start meaningfully. Create a dedicated role
and database (run once, as a PostgreSQL superuser — adjust the password):

```sql
CREATE ROLE erp_app WITH LOGIN PASSWORD 'choose-a-strong-password';
CREATE DATABASE erp_platform OWNER erp_app;
```

If you don't have PostgreSQL installed locally, the root `docker-compose.yml` starts one in
Docker (`docker compose up -d postgres`).

> **If you ever need to reset a forgotten `postgres` superuser password on Windows:** stop the
> PostgreSQL service, edit `pg_hba.conf` to temporarily set the `host`/`local` lines to `trust`,
> restart the service, run `psql -U postgres -c "ALTER ROLE postgres WITH PASSWORD 'new-password';"`,
> then revert `pg_hba.conf` to `scram-sha-256` and restart the service again.

### 2. Backend

```bash
cd backend/api-server
npm install
cp .env.example .env     # then edit DATABASE_*, SESSION_SECRET, COOKIE_SECRET
npm run migrate          # applies database/migrations/*.sql
npm run seed             # creates admin@erp-platform.local / DevPassword123! (dev only)
npm run dev              # http://localhost:4000
```

Swagger UI: `http://localhost:4000/api-docs`
Health check: `http://localhost:4000/health`

> Port **4000**, not 3000 — this is called out explicitly because 3000 is the conventional
> Express default; it was changed here only because another local project already used it on the
> development machine. Change `PORT` in `.env` freely.

### 3. Frontend

```bash
cd frontend/web-app
npm install
npm start      # ng serve, http://localhost:4200
```

Opening `http://localhost:4200/` redirects straight to the Login screen, which is the only
functional screen in this milestone.

## Testing

```bash
# Backend
cd backend/api-server
npm test            # unit + API tests; DB-dependent integration tests self-skip if PostgreSQL
                     # is unreachable (they log a warning rather than failing the whole suite)
npm run lint
npm run typecheck

# Frontend
cd frontend/web-app
npm test             # Vitest unit tests (login form validation, success and error paths)
npm run build        # production build
```

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Backend fails with `EADDRINUSE` | Another process is already using `PORT`. Change it in `.env`. |
| `/health` returns `"database": "down"` | Check `DATABASE_HOST/PORT/NAME/USER/PASSWORD` in `.env` and that PostgreSQL is running. |
| Backend throws "Invalid environment configuration" on boot | A required `.env` value is missing or too short (secrets must be ≥16 characters). |
| Frontend login requests fail with a network error | Confirm the backend is running and `environment.development.ts` → `apiBaseUrl` matches its port. |
| Integration tests under `tests/integration` are skipped | PostgreSQL was unreachable at test time; this is a self-skip, not a failure. |

## Next milestone

**Account Registration and Email/Mobile Verification** (see
[`documentation/architecture/ARCHITECTURE.md`](documentation/architecture/ARCHITECTURE.md) §
Development Phases).
