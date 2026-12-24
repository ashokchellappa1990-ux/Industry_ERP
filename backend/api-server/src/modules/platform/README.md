# Platform Module

## Responsibilities

Cross-cutting, read-only reference data shared by every other module: countries, the generic
`common_masters` dropdown store, and `application_settings` (application branding, developer/
copyright attribution, and theme colour configuration). Nothing here is tenant-scoped, and there
is no write endpoint for any of it - these are platform-level configuration, not business data.

## Database objects

- `countries` (`011`) - ISO country list with dial code and optional `default_currency_code`/
  `default_timezone` suggestions, consumed by organization setup and mobile-number country
  selectors.
- `common_masters` (`013`) - generic `(master_type, master_code)` lookup table backing every
  configuration-driven dropdown across the app (industry type, organization type, state, tax
  type, currency, time zone, language, address type, tax registration status, date format,
  number format). See the `organization` module for how it's consumed.
- `application_settings` (`012`, broadened in `020`) - generic `setting_group`/`setting_key`/
  `setting_value` store. Originally just `application_preferences` holding a single
  `application_name` row; broadened and renamed (not duplicated into a second table) once
  branding/attribution/theme configuration needed the same "change the DB, not the code" model.
  Grouped as `APPLICATION` (name, short name, description, tagline), `BRANDING` (developer name,
  copyright owner, copyright year mode, attribution/logo display flags) and `THEME` (16 colour
  tokens). `data_type` and `is_active` exist for future administration tooling; nothing in this
  module currently writes to this table or exposes a way to.

## APIs

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/api/v1/platform/countries` | public | Active country list |
| GET | `/api/v1/platform/app-config` | public | Branding, developer/copyright attribution and theme colours |
| GET | `/api/v1/platform/masters` | public | Active common-master records of a given type |

All three are read-only lookups with no sensitive data, so they're intentionally not behind
`requireSession` - every one of them is needed before a user has authenticated (the login screen
itself needs branding/theme).

## Business rules

- **One request, one cached value.** `PlatformSettingsService.getAppConfiguration()` loads every
  active `application_settings` row in a single query and builds the full `branding` /
  `attribution` / `theme` response from an in-memory key lookup - not one query per setting.
- **Per-key fallback, not all-or-nothing.** If a key is missing or inactive, only that field falls
  back to `DEFAULT_APP_CONFIG`; the rest of the response still reflects the database. This also
  means a fresh, unseeded database degrades to sensible defaults instead of a broken response.
- **Copyright year is computed, never stored as a literal**, unless `COPYRIGHT_YEAR_MODE` is
  deliberately set to a literal year instead of `DYNAMIC`.
- **The developer company logo is never served by this API.** `SHOW_COMPANY_LOGO` exists only as a
  documented "always false" setting; there is no logo field anywhere in the `AppConfiguration`
  response, and no endpoint to add one. The product's own visual identity (header, favicon, sidebar)
  is the theme + `app-config.applicationName` text, never the developer's mark. The frontend does
  reference the developer's logo as a static asset (`public/assets/branding/`) specifically in the
  "Developed by ..." attribution line on the login page and app footer - a deliberate, narrow
  exception scoped to that credit line only, distinct from this API and from the product's own
  identity.
- **Master data is authoritative, not just a listing.** Other modules (`organization`) re-validate
  every submitted master/country id or code against this module's active rows before trusting it -
  see `PlatformSettingsService.requireMasterById`/`requireMasterByCode`/`requireCountry`.
