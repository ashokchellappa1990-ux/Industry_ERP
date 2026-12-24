import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '../authentication/auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.isAuthenticated() ? authService.currentUser() : await authService.restoreSession();

  if (!user) {
    return router.createUrlTree(['/login']);
  }

  // A forced password-change nag (UX only, not a security boundary - the temporary password
  // already grants a valid session) - redirect everywhere except the change-password page itself.
  if (user.mustChangePassword && !state.url.startsWith('/change-password')) {
    return router.createUrlTree(['/change-password']);
  }

  return true;
};
