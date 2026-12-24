import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import type { ModuleCode, PermissionAction } from '../../shared/models/permission.model';
import { PermissionService } from '../services/permission.service';

export interface RequiredPermission {
  module: ModuleCode;
  action: PermissionAction;
}

// UX only, per AGENTS.md rule #4 - the backend independently denies the underlying action
// regardless of whether this guard is ever bypassed; it just avoids landing an unauthorized user
// on a page that will immediately fail every request it makes.
export const permissionGuard: CanActivateFn = async (route) => {
  const permissionService = inject(PermissionService);
  const router = inject(Router);

  const required = route.data['requiredPermission'] as RequiredPermission | undefined;
  if (!required) return true;

  await permissionService.waitUntilReady();

  return permissionService.can(required.module, required.action) ? true : router.createUrlTree(['/dashboard']);
};
