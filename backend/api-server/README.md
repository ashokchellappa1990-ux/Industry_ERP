# ERP Platform API Server

Node.js + Express.js + TypeScript backend for the ERP Platform, using direct parameterized SQL
through the `pg` driver and the Repository Pattern (no ORM).

## Prerequisites

- Node.js 20+ (tested with Node 24)
- PostgreSQL 13+ reachable from this machine

## Setup

```bash
cd backend/api-server
npm install
cp .env.example .env
# edit .env with your database credentials and generated secrets
```

Generate strong values for `SESSION_SECRET` and `COOKIE_SECRET`, e.g.:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Database

Create the database and an application role (run once, as a PostgreSQL superuser):

```sql
CREATE ROLE erp_app WITH LOGIN PASSWORD 'choose-a-strong-password';
CREATE DATABASE erp_platform OWNER erp_app;
```

Then point `.env` at that role/database and run the migrations:

```bash
npm run migrate          # applies database/migrations/*.sql in order
npm run migrate:status   # lists applied vs. pending migrations
```

Seed a development login (dev/test only — this milestone does not implement registration yet):

```bash
npm run seed
# creates admin@erp-platform.local / DevPassword123!
```

## Run

```bash
npm run dev     # tsx watch, http://localhost:4000
npm run build   # tsc -> dist/
npm start       # node dist/server.js
```

> Default port is **4000**, not 3000 — on this machine port 3000 is already used by another
> local project. Change `PORT` in `.env` if 4000 is also taken in your environment.

Swagger UI (non-production only): `http://localhost:4000/api-docs`
Health check: `http://localhost:4000/health`

## Test

```bash
npm test          # unit + API tests; DB-dependent tests self-skip if PostgreSQL is unreachable
npm run lint
npm run typecheck
```

## Folder structure

```text
src/
├── config/            environment, database and security configuration
├── core/
│   ├── database/       connection pool, query executor, transaction manager, migration runner
│   ├── authentication/ Argon2id password hashing, session type augmentation
│   ├── middleware/     error handler, request correlation id, session guard, 404
│   ├── exceptions/     AppError hierarchy
│   ├── validators/     centralized Zod request validation
│   ├── logging/        structured Pino logger (secrets redacted)
│   └── utilities/      standard API response envelope, async handler
├── modules/
│   └── identity/       login/logout/session module (routes, controllers, services, repositories)
├── documentation/       OpenAPI/Swagger spec assembly
├── app.ts               Express app wiring
└── server.ts             process entry point, graceful shutdown
```

See `src/modules/identity/README.md` for this module's APIs, database objects and business rules.
