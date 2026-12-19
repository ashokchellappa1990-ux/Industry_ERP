# API Standards

## Conventions

- Base path: `/api/v1`.
- REST resource endpoints; documented with OpenAPI 3 via `swagger-jsdoc` annotations directly on
  each route file, served at `/api-docs` (non-production only).
- Every response uses one of two envelopes:

```json
{ "success": true, "message": "Operation completed successfully", "data": {}, "meta": null }
```

```json
{ "success": false, "message": "Invalid request", "errors": [{ "field": "email", "message": "A valid email address is required" }] }
```

- `errors` is always an array, even for a single non-field error (empty array when there is
  none).
- Database-specific error details are never sent to the client — `core/middleware/error-handler.ts`
  logs the real error and returns a generic message for anything that isn't a known `AppError`.

## Permission policy

Every protected endpoint states its required permission explicitly next to the route
definition. Today, with only the identity module implemented:

| Method | Path | Policy |
|---|---|---|
| POST | `/api/v1/auth/login` | Public, rate-limited |
| POST | `/api/v1/auth/logout` | Requires an active session (`requireSession`) |
| GET | `/api/v1/auth/session` | Requires an active session (`requireSession`) |

As roles/permissions are introduced (Phase 9), this table grows to include the specific
permission key per endpoint (e.g. `USER_VIEW`, `USER_CREATE`), per the pattern in the original
architecture brief. The backend denies by default; frontend route guards and menu visibility are
UX only, never the authorization boundary.

## Validation

Centralized via Zod schemas (`modules/<module>/validators/*.validators.ts`) applied through
`core/validators/validate-request.ts`. A failed validation returns `422` with one entry in
`errors` per invalid field.

## Rate limiting

`express-rate-limit` guards `/api/v1/auth/login` (`LOGIN_RATE_LIMIT_WINDOW_MS` /
`LOGIN_RATE_LIMIT_MAX_ATTEMPTS` in `.env`), independent of the per-account lockout implemented in
the auth service.

## Correlation IDs

`core/middleware/request-context.ts` assigns an `x-correlation-id` (from the incoming header, or
a generated UUID) to every request, echoes it in the response header, and threads it through
`pino-http` structured logs so a single request can be traced across log lines.
