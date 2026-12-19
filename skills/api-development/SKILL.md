# API Development

## 1. Purpose and scope

How to design and document a new REST endpoint consistent with the rest of the platform. Full
rules: `documentation/api/API_STANDARDS.md`.

## 2. Mandatory technology standards

Express routes, Zod validation, `swagger-jsdoc` annotations inline on the route, served via
`swagger-ui-express` at `/api-docs` (non-production only). Base path `/api/v1`.

## 3. Folder structure

Routes live at `src/modules/<module>/routes/<module>.routes.ts`. OpenAPI spec assembly (the
shared `definition`, `components.securitySchemes`, etc.) lives in `src/documentation/swagger.ts`
— a new module's routes are picked up automatically by its glob (`apis: [...]`); you don't edit
that file to add a new module's endpoints, only to change the shared spec metadata.

## 4. Naming conventions

Path segments: lowercase, plural nouns for collections (`/auth` is the one deliberate exception —
it's an action-oriented module, not a resource). Query params: `camelCase`. JSON body/response
fields: `camelCase`.

## 5. Coding pattern: documenting an endpoint

Put a `@openapi` JSDoc block directly above the `router.<method>(...)` call it describes:

```ts
/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: Authenticate a user and start a server-side session
 *     requestBody: { ... }
 *     responses:
 *       200: { description: Login successful, session cookie is set }
 *       401: { description: Invalid credentials, inactive account or locked account }
 *       422: { description: Request validation failed }
 *       429: { description: Too many login attempts }
 */
router.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);
```

For any endpoint behind `requireSession` (or, later, a permission check), add:

```yaml
security:
  - cookieAuth: []
```

so Swagger UI reflects that it needs an authenticated session.

## 6. Response envelope

Always the two shapes in `documentation/api/API_STANDARDS.md` — produced by `sendSuccess`/
`sendError`, never assembled ad hoc in a controller.

## 7. Security requirements

State the permission policy for every new endpoint (even "Public, rate-limited" is a stated
policy) in both the route file's comment and the module's `README.md` table. Validate every
request body with a Zod schema before it reaches a controller.

## 8. Testing requirements

An API test (`supertest` against `createApp()`) per endpoint covering: validation failure shape,
the success path, and at least one realistic failure path (401/403/404/409 as applicable). See
`tests/api/auth-login-validation.test.ts`.

## 9. Common mistakes

- Returning a bare array or bare object instead of the `{ success, message, data, meta }` /
  `{ success, message, errors }` envelope.
- Skipping the `@openapi` block "for now" — Swagger UI is how another developer (or another AI
  session) discovers what exists; an undocumented endpoint is effectively invisible.
- Forgetting idempotency/rate-limit considerations on an endpoint that triggers a side effect
  (email send, payment, etc.) once those endpoints exist.

## 10. Code example

`src/modules/identity/routes/auth.routes.ts` end to end, plus `src/documentation/swagger.ts` for
how the spec is assembled.
