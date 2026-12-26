# ERP Platform — Architecture

## 1. Vision

A generic, multi-tenant, multi-industry ERP platform. The common foundation carries no
industry-specific logic; industries (Crusher & Aggregate, Quarry & Mining, Pharma, Textile,
Retail, Manufacturing, Food Processing, Construction, Trading & Distribution) are added later as
independent extension packages.

## 2. Organization model

```text
Platform → Tenant → Companies → Branches → Departments / Plants / Warehouses / Stores
         → Storage Locations → Users and Transactions
```

- One tenant can manage multiple legal companies; each company, multiple branches; each branch,
  multiple warehouses/departments.
- A user can belong to multiple tenants and hold different roles per company/branch.
- **Global user identity is separate from tenant and organization membership.** The `users` table
  has no `tenant_id`/`organization_id` column — it is intentionally tenant-agnostic. Tenant and
  organization membership are modeled as their own join tables
  (`user_tenant_memberships`, `user_organization_memberships`), referencing `users.id`,
  `tenants.id` and `organizations.id`. See §5a below and
  `documentation/database/DATABASE_STANDARDS.md` for the full schema.
- A tenant is the top-level customer boundary and may contain multiple organizations
  (`organizations.tenant_id`). Tenant and organization *creation* (onboarding) remain out of
  scope for this milestone — only the schema and membership-consistency constraints exist so
  far; see §6.

## 3. Logical layers

1. **Presentation** — Angular Web ERP, (future) mobile app, platform admin / customer / supplier
   portals.
2. **API and Security** — REST endpoints, authentication, authorization, validation, versioning,
   rate limiting, error handling, Swagger.
3. **Platform Services** — identity, tenant, organization, user, role/permission, subscription,
   billing, workflow, approval, notification, document, audit, configuration, integration
   management. *(Only Identity is implemented so far.)*
4. **Common ERP Services** — master data, CRM, sales, procurement, inventory, warehouse,
   finance, HR, payroll, assets, maintenance, projects, production, quality, reporting.
   *(Not implemented yet.)*
5. **Industry Extensions** — one package per industry. *(Not implemented yet.)*
6. **Data and Infrastructure** — PostgreSQL, connection pooling, SQL repositories, transactions,
   object storage, cloud infrastructure, monitoring/logging.

## 4. Database strategy

**Shared PostgreSQL database + shared schema.** All tenants will use common tables with tenant
ownership references once tenants exist. Tenant isolation rules (every tenant-owned record has a
valid tenant reference, tenant context comes from authenticated server-side identity and never
from a client-supplied header, cross-tenant access denied by default) apply from the point
tenants are introduced; they are listed here so later milestones do not regress on them.

Database access is **direct parameterized SQL via the `pg` driver + the Repository Pattern** —
no ORM. See `documentation/database/DATABASE_STANDARDS.md`.

## 5. What this milestone implements

- `backend/api-server`: Express + TypeScript API, layered as
  `routes → middleware → controllers → validators → services → repository interfaces →
  repository implementations → SQL queries → models/types → database infrastructure`.
- `frontend/web-app`: Angular 22 application with `core/` (authentication, interceptors),
  `shared/` (reusable button/input/alert components, models, utilities) and
  `features/authentication/` (Login page + placeholder Create Account / Forgot Password pages).
- Database: `users`, `user_credentials`, `sessions` (session store), `auth_audit_log` (security
  event history), `tenants`, `organizations`, `user_tenant_memberships`,
  `user_organization_memberships` — see §5a.
- Auth: Argon2id password hashing (stored in `user_credentials`, separate from `users`),
  server-side sessions via `express-session` + `connect-pg-simple`, login rate limiting, account
  lockout after repeated failures.
- Swagger/OpenAPI documentation for the `/api/v1/auth/*` endpoints.

## 5a. Multi-tenant database foundation

This milestone added the schema needed to support the future registration → verification →
login → organization setup → tenant creation journey, **without** implementing any of the
onboarding APIs/UI themselves (those remain future milestones — see §6).

```text
users (1) ──── (1) user_credentials
  │
  │  (via user_tenant_memberships)
  ├──────────────< user_tenant_memberships >────────── tenants (1) ──< organizations
  │                                                                          │
  └──────────────< user_organization_memberships >─────────────────────────┘
                        (composite FK requires a matching
                         user_tenant_memberships row)
```

- **`users`** — global, tenant-agnostic identity: `username`, `email` (nullable, optional),
  `mobile_number`, `full_name`, `account_status`. Case-insensitive uniqueness on
  `username`/`email` is enforced via generated `STORED` columns
  (`username_normalized`, `email_normalized`) with unique indexes on those, not on the raw
  columns.
- **`user_credentials`** — one row per user (`UNIQUE (user_id)`), holding only the Argon2id
  `password_hash`. Kept separate from `users` so profile reads never need to touch credential
  data, and so a future multi-factor/multi-credential design doesn't require reshaping `users`.
- **`tenants`** — top-level customer boundary. No `users.tenant_id` exists; tenants are reached
  only through `user_tenant_memberships`.
- **`organizations`** — belongs to exactly one tenant (`organization_id → tenants.id`,
  `ON DELETE RESTRICT`); a tenant may have multiple organizations.
- **`user_tenant_memberships`** — many-to-many join between `users` and `tenants`,
  `UNIQUE (user_id, tenant_id)` preventing duplicates.
- **`user_organization_memberships`** — many-to-many join between `users` and `organizations`,
  `UNIQUE (user_id, organization_id)` preventing duplicates. Carries a denormalized `tenant_id`
  column, auto-populated by a `BEFORE INSERT/UPDATE` trigger from the organization's own
  `tenant_id`, which backs a **composite foreign key** `(user_id, tenant_id) →
  user_tenant_memberships (user_id, tenant_id)`. This is the database-level guarantee that a
  user cannot hold organization membership without first holding membership in that
  organization's tenant — enforced by PostgreSQL itself, not only in application code.
  - Known narrow limitation: the composite FK checks that a tenant-membership *row* exists, not
    that its `membership_status` is `active`. A revoked-but-not-deleted tenant membership does
    not yet retroactively block organization access; that finer-grained check is deferred to the
    future authorization-service work in Phase 9.

Full column list, constraint names, indexes and the migration-by-migration history are in
`documentation/database/DATABASE_STANDARDS.md`.

## 6. What is explicitly deferred

Tenant *onboarding* (the create-tenant/create-organization APIs and UI), company/branch/warehouse
creation, full user management, role management UI, workflow designer, subscription/billing,
finance/sales/procurement/inventory, industry modules, and the mobile application are **not**
part of this milestone. The `tenants`/`organizations`/membership *tables* now exist (§5a) so that
the schema doesn't need to be redesigned later, but no code path creates a tenant or organization
row yet, and no unnecessary ERP tables exist, by design (see §19 of the original architecture
brief: "no unnecessary ERP tables").

## 7. Development phases (reference)

| Phase | Scope | Status |
|---|---|---|
| 1 | Project initialization and environment | Done |
| 2 | Enterprise UI design system | Done |
| 3 | Login UI | Done |
| 4 | Authentication APIs and database | Done |
| 5 | Account registration and verification | **Next** |
| 6 | Tenant creation | Pending |
| 7 | Company and branch onboarding | Pending |
| 8 | Warehouse and storage locations | Pending |
| 9 | User, role and permission management | In progress — Role Management (permission registry, Role Master CRUD), Employee Master (employee records, address/emergency contact, reporting manager), and permission enforcement (`core/authorization/`, retrofitted across all 12 modules' services, frontend route guard/sidebar/button gating) done; User management (invite/assign-role flow) remains |
| 10 | Workflow and approval foundation | Pending |
| 11 | Common ERP modules | Pending |
| 12 | Industry extension packages | Pending |
| 13 | Subscription and billing | Pending |
| 14 | Enterprise deployment and scalability | Pending |

## 8. Known deviations from the approved baseline (and why)

- **Backend port is 4000, not 3000.** Port 3000 was already in use by an unrelated local project
  on the development machine. This is a local environment detail, not an architecture decision —
  `PORT` is a `.env` value and can be changed per environment.
- **`sessions` table columns (`sid`, `sess`, `expire`)** don't follow the `id`/snake_case entity
  convention. This is a deliberate, narrow exception: `connect-pg-simple` (the session store) owns
  that schema contract. It is documented inline in the migration file and in
  `src/modules/identity/README.md`.
- **Organization logos are stored on local disk, not in PostgreSQL or object storage**, via the
  `multer` package (added as a new dependency — memory storage only, so uploads are content-sniffed
  before ever touching disk; see `core/utilities/file-signature.util.ts`). No cloud/object storage
  dependency was approved for this milestone, and `bytea`-in-Postgres was rejected as a poor long-
  term fit for binary files. Files live under `backend/api-server/uploads/organizations/<id>/`
  (gitignored). This only touches `src/modules/organization/services/organization-logo.service.ts`,
  so a future move to S3-compatible storage is a single-file change. See
  `src/modules/organization/README.md`.
- **Primary keys are `BIGSERIAL` (auto-incrementing integers), not UUID**, reversing this
  document's original "Use UUID primary keys for platform entities" decision. Changed at the
  user's explicit request, after being shown the full scope (every table, every foreign key, a
  live data remap) and the security tradeoff this gives up: sequential ids are enumerable (an
  unauthenticated or low-privilege actor could estimate row counts, e.g. by probing
  `/organizations/2`, `/organizations/3`, ...), which is exactly the property UUIDs were chosen
  to avoid. `BIGSERIAL`/`BIGINT` was used rather than `SERIAL`/`INTEGER` specifically because
  `pg`'s default type parser returns `int8` columns as JavaScript strings (same as UUIDs were),
  so no backend domain-model or frontend type had to change — only the Zod format validators
  (`organization.validators.ts`'s `idField()`, `platform.validators.ts`'s `parentId`) moved from
  `.uuid()` to a `/^\d+$/` digit check, and the one explicit SQL cast in
  `common-master.queries.ts` moved from `::uuid` to `::bigint`. Applied via
  `database/migrations/030_convert_primary_keys_to_serial.sql`, which adds new serial/bigint
  columns, backfills them from the existing UUID columns, drops the UUID columns, and re-adds
  every primary key, foreign key, unique constraint and index under its original name. Every
  API-facing id remains a `string` end to end (now digit-string content, e.g. `"1"`, instead of
  UUID-formatted content) — no request/response contract changed shape.
- **The application-wide loading indicator (`AppLoaderComponent`,
  `frontend/web-app/src/app/shared/components/loader/app-loader.ts`) animates the literal
  ScopeToSolution "S" ribbon emblem and "ScopeToSolution" wordmark**, reversing this document's
  branding rule that ScopeToSolution appears only as small developer-attribution text (e.g. the
  login footer) and never as the application's own logo/icon. The user was shown this conflict
  directly and asked to choose between keeping RockToFort's own identity on the loader or using
  the literal ScopeToSolution emblem; they explicitly chose the latter. The loader's colour
  sequence (blue → teal → orange, matching the "S" emblem's three segments) is still drawn from
  the same centralized `--app-color-primary` / `--app-color-secondary` / `--app-color-accent`
  design tokens used everywhere else in the app, not hardcoded hex values. This is a simplified,
  original CSS build-up of three coloured bars evoking the emblem's silhouette — not a pixel-exact
  vector trace of the reference artwork.
- **Item Category/Sub-category (`item_categories`) is its own dedicated, organization-scoped
  table, not an entry in the generic `common_masters` table.** Every other lookup used by Item
  Master (`ITEM_TYPE`, `UOM`) — and every lookup used by every other module (`CUSTOMER_TYPE`,
  `SUPPLIER_TYPE`, `ENTITY_NATURE`, etc.) — is a seed-only, platform-wide row in `common_masters`,
  never created or edited by end users. Item categories break that pattern on purpose: the user
  explicitly asked for an unlimited-depth, user-managed hierarchy that one organization's users can
  extend from the Item Setup screen itself, and that must never be visible to, or selectable by, a
  different organization. `common_masters` has no per-organization scoping and is not meant to
  accept user-submitted rows, so reusing it would have meant either leaking categories across
  organizations or retrofitting tenant-scoping onto a table every other module depends on being
  global. `item_categories` instead gets its own small table (self-referencing `parent_category_id`
  for unlimited depth, `organization_id`/`tenant_id` scoping, sibling-name uniqueness enforced per
  parent) and its own minimal `GET/POST /items/categories` API — added in
  `database/migrations/042_create_items_module.sql`. See
  `backend/api-server/src/modules/item/services/item-category.service.ts`.
- **`qrcode` (frontend-only, new top-level dependency) renders the QR code on the First/Second
  Weighment printable token.** The token encodes only the weighment's own gate entry number as
  plain text (there is no scan-to-lookup endpoint yet) — purely a visual element matching the
  user-supplied sample template, generated entirely client-side with no network call. The user was
  asked whether to add this dependency or skip the QR code entirely, and explicitly chose to add
  it rather than ship a placeholder. See
  `frontend/web-app/src/app/core/services/weighment-token-print.service.ts`.
