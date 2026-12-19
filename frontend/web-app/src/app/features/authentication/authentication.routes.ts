import type { Routes } from '@angular/router';

export const authenticationRoutes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
    title: 'Sign In — ERP Platform',
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/coming-soon/coming-soon').then((m) => m.ComingSoonPage),
    data: { title: 'Create Account', message: 'Account registration will be available in the next development milestone.' },
    title: 'Create Account — ERP Platform',
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./pages/coming-soon/coming-soon').then((m) => m.ComingSoonPage),
    data: { title: 'Forgot Password', message: 'Password recovery will be available in an upcoming milestone.' },
    title: 'Forgot Password — ERP Platform',
  },
];
