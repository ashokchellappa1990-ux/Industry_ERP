import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: '',
    loadChildren: () => import('./features/authentication/authentication.routes').then((m) => m.authenticationRoutes),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
