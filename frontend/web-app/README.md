# ERP Platform — Web App

Angular 22 frontend for the ERP Platform. Presentation and API-client layer only — all
authoritative business logic and validation live in the backend
(`backend/api-server`).

## Setup

```bash
npm install
npm start          # ng serve, http://localhost:4200 (proxies nowhere; set
                    # src/environments/environment.development.ts → apiBaseUrl to match the
                    # backend's port if you changed it from the default 4000)
```

Opening `http://localhost:4200/` redirects to `/login`, the only implemented screen.

## Build / test

```bash
npm run build   # production build to dist/web-app
npm test        # Vitest unit tests (ng test)
npm run lint    # if configured; otherwise rely on `ng build`'s type checking
```

## Structure

```text
src/app/
├── core/                authentication state (AuthService), HTTP interceptor
├── shared/               reusable components (button, text-input, password-input, alert),
│                         models, utilities
├── features/authentication/
│   ├── pages/login/       the Login screen
│   ├── pages/coming-soon/ placeholder for Create Account / Forgot Password
│   └── authentication.routes.ts
├── app.routes.ts
└── app.config.ts
└── styles/                design tokens, Bootstrap 5 theming, shared component styles
```

See `documentation/development-standards/CODING_STANDARDS.md` and
`skills/frontend-development/SKILL.md` for conventions when adding to this.

## Known limitation

This environment has no browser-automation tool available to visually screenshot the rendered
page. Verification performed instead: `ng build` succeeds, `ng test` passes (including a
behavioral test of the login form's invalid/success/error paths), and the dev server was
confirmed via HTTP to serve the correct page title and to resolve `/login` and `/register`
through the Angular router. A human should do a one-time visual check in an actual browser before
treating the design as final.
