# Coding Standards

## Backend (Node.js + Express + TypeScript)

Strict layer separation, enforced by folder structure in `backend/api-server/src`:

```text
routes → middleware → controllers → validators → services
       → repository interfaces → repository implementations → SQL queries
       → models/types → database infrastructure
```

Rules:

- Controllers stay thin: parse the request, call a service, call `sendSuccess`/throw an
  `AppError`. No SQL, no business rules in controllers.
- Business rules live in `services/*.service.ts`. Services depend on repository **interfaces**,
  never on a concrete Postgres repository class directly (wiring happens once, in each module's
  `*.container.ts` composition file — see `src/modules/identity/identity.container.ts`).
- All database operations go through a repository. SQL text lives in `queries/*.queries.ts`,
  separate from the repository class that executes it.
- Every thrown error the API should report to the client extends `AppError`
  (`core/exceptions/app-error.ts`); the centralized `errorHandler` middleware is the only place
  that formats error responses.
- Request validation is centralized: a Zod schema per endpoint, applied through
  `validateBody()` (`core/validators/validate-request.ts`). Controllers never re-validate.
- No `any` without a specific reason — `tsconfig.json` runs in `strict` mode with
  `noUnusedLocals`/`noUnusedParameters` on.
- A module (e.g. `modules/identity`) does not reach into another module's repositories or tables
  directly. Cross-module access goes through that module's service layer once such modules exist.

## Frontend (Angular 22 + TypeScript)

- Standalone components only (no `NgModule`s). Pages are lazy-loaded via `loadComponent` /
  `loadChildren` in route definitions.
- Signals (`input()`, `signal()`, `computed()`) for component state, not `@Input()`/RxJS
  `BehaviorSubject` plumbing, unless a stream genuinely needs RxJS operators.
- Reactive Forms (`FormBuilder.nonNullable.group`) for anything with validation.
- `ChangeDetectionStrategy.OnPush` on page-level components.
- Business logic (financial calculations, stock/approval rules, authoritative validation) never
  lives in a component — the component calls a service, and the service calls the API. The API
  is always authoritative; client-side validation is UX only.
- Shared, reusable UI controls (`shared/components/**`) implement `ControlValueAccessor` where
  they bind into a form, so they work with `formControlName` like any native input.
- Global design tokens and Bootstrap theming live in `src/styles/**`; a component only writes
  scoped styles for layout that genuinely belongs to it, not for a reusable control.

## Naming

See `documentation/database/DATABASE_STANDARDS.md` for the database naming table. In
TypeScript: `camelCase` for variables/functions, `PascalCase` for classes/types/components,
`kebab-case` for file and folder names.

## What not to do

- No ORM (Prisma/TypeORM/Sequelize) as the data-access layer — direct parameterized SQL +
  Repository Pattern only.
- No Redis or other in-memory store in this phase.
- No business logic duplicated between frontend and backend beyond optional client-side UX
  hints.
- No new abstraction (base classes, generic frameworks, config-driven engines) introduced ahead
  of an actual second use case.
