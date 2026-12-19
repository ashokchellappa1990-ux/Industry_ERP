# Frontend Development

## 1. Purpose and scope

How to add a screen or reusable control to `frontend/web-app` (Angular 22, standalone
components, TypeScript, Bootstrap 5/SCSS) consistent with the enterprise UI design system.

## 2. Mandatory technology standards

- Standalone components only — no `NgModule`.
- Signals (`input()`, `signal()`, `computed()`) for component state.
- Reactive Forms for anything with validation.
- `HttpClient` + the `credentialsInterceptor` (already wired in `app.config.ts`) for every API
  call — never `fetch` directly, so the session cookie and `withCredentials` stay consistent.
- Bootstrap 5 is the layout/utility foundation, themed via Sass `@use ... with (...)` in
  `src/styles/styles.scss` — never override Bootstrap with `!important` in a feature file.

## 3. Folder structure

```text
src/app/
├── core/               authentication state, interceptors, guards (app-wide, singleton)
├── shared/              components/, directives/, pipes/, models/, utilities/ (reusable, no
│                        feature-specific business logic)
├── features/<feature>/  pages/, components/, services/, models/, <feature>.routes.ts
├── app.routes.ts
└── app.config.ts
```

A screen's own markup/logic lives in `features/<feature>/pages/<page>/`; anything more than one
feature could plausibly reuse belongs in `shared/`.

## 4. Naming conventions

Files: `kebab-case.ts` / `.html`. Classes: `PascalCase` (`LoginPage`, `AuthService`). Selectors:
`app-<kebab-name>`. One component per folder, named after its folder
(`pages/login/login.ts` exports `LoginPage`).

## 5. Coding patterns

### Adding a reusable form control

Implement `ControlValueAccessor` so it works with `formControlName` — see
`shared/components/inputs/text-input/text-input.ts` and `password-input/password-input.ts` for
the pattern (signal `input()`s for label/placeholder/validation state, `writeValue` /
`registerOnChange` / `registerOnTouched` / `setDisabledState`, a private `onChange` callback
invoked from the native `(input)` event).

### Adding a page

1. Create `features/<feature>/pages/<page>/<page>.ts` (+ `.html`, and `.scss` only if the page
   genuinely needs layout not already covered by a shared style partial).
2. Register it in `features/<feature>/<feature>.routes.ts` via `loadComponent` (lazy).
3. Reuse `shared/components/**` for every button/input/alert — don't recreate one.
4. Call the backend only through a `core/` service (e.g. `AuthService`), never `HttpClient`
   directly from a component.
5. Treat the API as authoritative: show its validation/error messages; don't invent client-only
   business rules it doesn't enforce.

### Calling the API and handling errors

Use `extractApiError()` (`shared/utilities/api-error.util.ts`) to turn an `HttpErrorResponse`
into a `{ message, fieldErrors }` pair matching the backend's standard error envelope — don't
parse `error.error` inline in a component.

## 6. Security requirements

- Never store a token in `localStorage`/`sessionStorage` — authentication is a cookie the browser
  manages; the frontend only needs to know the current user, not a credential.
- A route guard is a UX convenience (redirect to login if we already know there's no session),
  never the actual authorization boundary — the backend enforces that independently.
- Never echo a password or other secret value into a template, log, or error message.

## 7. Testing requirements

Vitest (`ng test`) for every page with logic: invalid-form submission doesn't call the service,
a successful call updates the UI state, a failed call surfaces the server's message. See
`features/authentication/pages/login/login.spec.ts` for the pattern (inject a fake service via
`{ provide: AuthService, useValue: { login: vi.fn() } }` rather than hitting a real backend).

## 8. Common mistakes

- Building a new button/input from scratch instead of reusing `shared/components/**`.
- Putting API-shape interfaces in `shared/models` when they're specific to one feature — put
  request/response DTOs in `features/<feature>/models/`, and only truly cross-feature shapes
  (like `PublicUser`) in `shared/models/`.
- Styling a reusable component with component-scoped CSS instead of the shared `styles/components/*`
  partials, causing the same control to look different in two places.
- Assuming a successful HTTP call means the user is "logged in forever" — session expiry is
  still possible; don't cache state that the backend hasn't confirmed.

## 9. Code example

`features/authentication/pages/login/login.ts` + `.html` is the reference: reactive form,
signal-based `isSubmitting`/`serverError`/`authenticatedUser` state, reused `app-text-input` /
`app-password-input` / `app-button` / `app-alert` components, and `extractApiError()` for error
handling.
