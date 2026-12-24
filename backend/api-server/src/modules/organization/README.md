# Organization Module

## Responsibilities

Organization setup: the one-time flow where a logged-in user creates their tenant and first
organization, and is attached to both as a member. Initially scoped to the Crusher and Quarry
industries (driven entirely by `common_masters` seed data, not a code-level restriction - adding a
new `INDUSTRY_TYPE` row makes it available without a deployment).

This module writes to `tenants`, `organizations`, `user_tenant_memberships` and
`user_organization_memberships` (all created at the schema level by the `identity` module's
migrations `006`-`009`), and owns `organization_tax_registrations` (`016`),
`organization_addresses` (`017`) and `roles` (`018`) outright. It does not own companies,
branches, warehouses, or a full permissions engine - those are later milestones.

## Dependencies

- `core/database` — connection pool, query executor, transaction manager.
- `core/middleware` — `requireSession` (the authenticated user is always taken from
  `req.session.userId`, never from the request body).
- `platform` module's `PlatformSettingsService` — used read-only, to validate every
  frontend-supplied master/country id or code against active `common_masters`/`countries` rows
  before trusting it. A service-to-service call, not a cross-module repository import.

## APIs

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | `/api/v1/organizations` | authenticated | Create the tenant + organization for the current user |
| GET | `/api/v1/organizations/current` | authenticated | Return the current user's organization, or `null` |
| POST | `/api/v1/organizations/current/logo` | authenticated | Upload (or replace) the current user's organization logo |
| GET | `/api/v1/organizations/current/logo` | authenticated | Return the current user's organization logo image |

Dropdown data for this form is loaded from the `platform` module's
`GET /api/v1/platform/masters?type=...` endpoint, not hardcoded here.

## Database objects

- `organization_tax_registrations` (`016`) — one row per tax type an organization holds (an
  organization can have both GST and PAN at once). Unique per `(organization_id, tax_type_id)`.
- `organization_addresses` (`017`) — one row per address; a partial unique index allows only one
  `is_primary = true` row per organization. Only a primary address is created by this milestone's
  setup flow; the table is structured to support additional address types later.
- `organizations` extended (`015`) with classification (`organization_type_id`,
  `industry_type_id` → `common_masters.id`), country/regional preference fields, business
  contact fields, and logo metadata (`logo_file_name`, `logo_mime_type`, `logo_size_bytes`, all
  nullable) - all 1:1 with the organization, so they live as columns rather than a child table.
- `roles` (`018`) — a minimal base table (`role_code`, `role_name`, `description`, `is_system`),
  seeded with `ADMIN` and `MEMBER`. `user_organization_memberships.role_id` (`019`) is a required
  FK to it. This is deliberately not a full RBAC module - there are no `permissions` or
  `role_permissions` tables yet, and nothing enforces role-based access on any endpoint. It exists
  so organization setup can record that the creating user administers the organization, and so a
  future permissions/invite-member milestone has a table to build on rather than a flag to
  migrate away from.

## Business rules

- **One organization per user, for now.** `OrganizationSetupService.createOrganization` rejects
  (`409 Conflict`) a second attempt once the user already has an active
  `user_organization_memberships` row. The schema itself does not forbid a user joining multiple
  organizations later (that is in fact the documented long-term model) - this is a deliberate,
  narrower rule for the current single-organization onboarding flow.
- **Everything or nothing.** Tenant, organization, tax registrations, address, and both
  memberships are created inside one `withTransaction` call; any failure rolls back all of it.
- **Every master/country reference is re-validated server-side** against active rows before use -
  a frontend-supplied id or code is never trusted as-is. This covers organization type, industry
  type, country, currency, time zone, date format, number format, language, tax type, tax
  registration status, address type, and state.
- **Tax registration validation is metadata-driven.** Each `TAX_TYPE` master row's `metadata`
  JSON (`fieldLabel`, `minLength`, `maxLength`, `registrationRequired`, `expiryDateApplicable`)
  drives whether a registration number is mandatory, its length bounds, and whether an expiry
  date is even accepted - not a hardcoded per-country rule in this module.
- **Tenant code generation.** The tenant created alongside the organization gets `tenant_code =
  organizationCode` on the first attempt; on a collision (a different tenant already used that
  code - `tenant_code` is globally unique, unlike `organization_code`, which is only unique per
  tenant) it retries with a short random suffix, up to 5 attempts, each inside its own rolled-back
  transaction.
- **The creating user is assigned the `ADMIN` role by default.** `OrganizationSetupService` looks
  up the seeded `ADMIN` role and writes its id onto the creator's `user_organization_memberships`
  row within the same transaction. This is record-keeping only - no endpoint currently checks
  `role_id` to gate access, so it does not yet grant any feature beyond what every authenticated
  member can already do. Enforcing permissions per role, and letting an admin add further members
  (who would default to `MEMBER`), are both explicitly deferred to a future RBAC/invite-member
  enhancement.
- **No email is sent on creation.** `notifyOrganizationCreated` is an intentional no-op hook
  called after the transaction commits, so a future notification module can be wired in without
  changing the transaction/service boundary. No mail dependency is installed by this milestone.
- **Logo upload is optional and separate from organization creation.** `POST
  .../current/logo` accepts a single `multipart/form-data` file under the field name `logo`,
  validates it by its actual file signature (PNG/JPEG/WEBP), not by the client-supplied filename
  or `Content-Type`, rejects anything over 5 MB, and stores it on local disk under
  `backend/api-server/uploads/organizations/<organizationId>/` (gitignored - see "Known
  deviations" below). Re-uploading replaces the previous file.
