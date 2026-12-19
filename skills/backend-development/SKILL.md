# Backend Development

## 1. Purpose and scope

How to add a new API module to `backend/api-server` (Node.js + Express + TypeScript) consistent
with the rest of the platform. Covers everything below the HTTP layer except raw SQL (see
`skills/database-development/SKILL.md`) and request/response shape (see
`skills/api-development/SKILL.md`).

## 2. Mandatory technology standards

- TypeScript strict mode (`tsconfig.json` already enforces this — don't weaken it).
- Express 4, `pg` driver, no ORM.
- Zod for request validation, Argon2id for any password handling, Pino for logging.
- Every module is self-contained under `src/modules/<module-name>/`.

## 3. Folder structure (per module)

```text
src/modules/<module>/
├── routes/<module>.routes.ts
├── controllers/<module>.controller.ts
├── services/<module>.service.ts
├── repositories/
│   ├── interfaces/<entity>.repository.ts
│   └── implementations/postgres-<entity>.repository.ts
├── validators/<module>.validators.ts
├── queries/<entity>.queries.ts
├── models/<entity>.model.ts
├── types/<module>.types.ts
├── <module>.container.ts        (wires concrete repositories into services)
└── README.md
```

Reference implementation: `src/modules/identity/`.

## 4. Naming conventions

See `documentation/database/DATABASE_STANDARDS.md` for the database side. In code: files
`kebab-case.ts`, classes `PascalCase`, interfaces named for what they are (`UserRepository`, not
`IUserRepository`), domain models in `camelCase` fields even though the underlying column is
`snake_case` — the repository implementation does that translation.

## 5. Coding pattern: adding an endpoint

1. **Model** (`models/<entity>.model.ts`): the domain shape, `camelCase`, plus a
   `toPublic<Entity>()` function if some fields (password hashes, internal flags) must never
   leave the service layer.
2. **Query** (`queries/<entity>.queries.ts`): a `const <Entity>Queries = { ... } as const` object
   of parameterized SQL strings. No logic here, just text.
3. **Repository interface** (`repositories/interfaces/<entity>.repository.ts`): the contract the
   service depends on.
4. **Repository implementation** (`repositories/implementations/postgres-<entity>.repository.ts`):
   takes a `DatabaseClient` (never `pg` directly — see `core/database/connection/database-client.interface.ts`)
   in its constructor, maps DB rows to the domain model, and exports both the class and a
   default instance built with the shared `queryExecutor`.
5. **Service** (`services/<module>.service.ts`): business rules only, depends on repository
   *interfaces* passed into its constructor. Throws `AppError` subclasses
   (`core/exceptions/app-error.ts`) for anything the API should report; never builds an HTTP
   response itself.
6. **Container** (`<module>.container.ts`): the one place that `new`s up the concrete service
   with its concrete repositories — this is the module's composition root.
7. **Validator** (`validators/<module>.validators.ts`): a Zod schema per request body shape.
8. **Controller** (`controllers/<module>.controller.ts`): `asyncHandler`-wrapped functions that
   read `req`, call the service, call `sendSuccess`. No `try/catch` needed — `asyncHandler`
   forwards rejections to the centralized error handler.
9. **Route** (`routes/<module>.routes.ts`): wires `validateBody(schema)` → optional
   `requireSession`/rate limiter → controller function, with a `@openapi` JSDoc block per route.

## 6. Reusable implementation patterns

- **Standard success/error envelope**: always via `sendSuccess`/`sendError`
  (`core/utilities/api-response.ts`) — never `res.json(...)` directly from a controller.
- **Async route handlers**: always wrap with `asyncHandler` (`core/utilities/async-handler.ts`)
  so a thrown/rejected error reaches `errorHandler` instead of crashing the process.
- **Multi-statement business operations**: use `withTransaction()`
  (`core/database/transaction/transaction-manager.ts`) once an operation must write to more than
  one table atomically.

## 7. Security requirements

See `documentation/security/SECURITY_STANDARDS.md` in full. Minimum per new endpoint: validate
input with Zod, state its permission policy explicitly, never log secrets (the logger already
redacts known field names — don't log raw `req.body` yourself as a workaround).

## 8. Testing requirements

- Unit test any pure logic (hashing, calculations) with no I/O.
- API test (`supertest` against `createApp()`) for validation and the happy/error paths of each
  endpoint.
- Integration test for anything that must hit PostgreSQL for real; follow the self-skip pattern
  in `tests/integration/auth-login.test.ts` (check `checkDatabaseHealth()` in `beforeAll`, and
  have every `it()` return early with a console warning if the database isn't reachable, rather
  than failing the whole suite in an environment without one).

## 9. Common mistakes

- Writing SQL directly in a controller "just this once." Don't — it breaks the one thing this
  layering buys you (the ability to swap the database later, and to unit-test services without a
  real database).
- Importing a concrete `Postgres*Repository` into a service file. Services take interfaces;
  wiring happens only in the module's `.container.ts`.
- Returning the raw Zod error or a raw Postgres error to the client. Map to the standard
  `errors: [{ field, message }]` shape, or let `AppError`/`errorHandler` do it.
- Forgetting `requireSession` (or the eventual permission middleware) on a route that should not
  be public.

## 10. Code example

See `src/modules/identity/` end-to-end: `routes/auth.routes.ts` →
`controllers/auth.controller.ts` → `services/auth.service.ts` →
`repositories/implementations/postgres-user.repository.ts` → `queries/user.queries.ts`.
