# Shared

Reserved for TypeScript contracts, constants and types shared verbatim between
`frontend/web-app` and `backend/api-server` (e.g. permission key enums, DTO shapes) once a
package/workspace wiring exists to consume them from both sides.

Not used yet: this milestone's frontend and backend each define their own matching request/response
types independently (`backend/api-server/src/modules/identity/types/auth.types.ts` and
`frontend/web-app/src/app/features/authentication/models/auth.models.ts`), which is simple enough
not to warrant a shared package yet. Introduce real content here only when a second consumer
actually needs it, together with the workspace configuration to import it from.
