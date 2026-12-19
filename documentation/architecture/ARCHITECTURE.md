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
- **Global user identity is separate from tenant membership.** The `users` table introduced in
  this milestone has no `tenant_id` column — it is intentionally tenant-agnostic. Tenant
  membership will be modeled as its own table (`tenant_memberships`) in a later milestone,
  referencing `users.id`.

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
- Database: `users`, `sessions` (session store), `auth_audit_log` (security event history).
- Auth: Argon2id password hashing, server-side sessions via `express-session` +
  `connect-pg-simple`, login rate limiting, account lockout after repeated failures.
- Swagger/OpenAPI documentation for the `/api/v1/auth/*` endpoints.

## 6. What is explicitly deferred

Tenant onboarding, company/branch/warehouse creation, full user management, role management UI,
workflow designer, subscription/billing, finance/sales/procurement/inventory, industry modules,
and the mobile application are **not** part of this milestone. No database tables for those
domains exist yet, by design (see §19 of the original architecture brief: "no unnecessary ERP
tables").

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
| 9 | User, role and permission management | Pending |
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
