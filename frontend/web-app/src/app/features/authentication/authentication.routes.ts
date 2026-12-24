import type { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';

export const authenticationRoutes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
    title: 'Sign In',
  },
  {
    path: 'change-password',
    loadComponent: () => import('./pages/change-password/change-password').then((m) => m.ChangePasswordPage),
    canActivate: [authGuard],
    title: 'Change Password',
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register').then((m) => m.RegisterPage),
    title: 'Create Account',
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./pages/coming-soon/coming-soon').then((m) => m.ComingSoonPage),
    data: { title: 'Forgot Password', message: 'Password recovery will be available in an upcoming milestone.' },
    title: 'Forgot Password',
  },
];
