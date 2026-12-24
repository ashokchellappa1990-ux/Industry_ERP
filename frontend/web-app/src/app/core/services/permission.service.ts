import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, filter, firstValueFrom, map, take } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ApiSuccessResponse } from '../../shared/models/api-response.model';
import type { ModuleCode, PermissionAction } from '../../shared/models/permission.model';
import { OrganizationService } from './organization.service';

interface MyPermissionsResponseData {
  permissions: string[];
}

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly http = inject(HttpClient);
  private readonly organizationService = inject(OrganizationService);
  private readonly destroyRef = inject(DestroyRef);

  // Starts empty (fail closed) - nothing renders as available until the real permission set has
  // loaded for the current organization, matching the backend's own deny-by-default behaviour.
  private readonly grantedPermissions = signal<ReadonlySet<string>>(new Set());

  // Flips false->true->false as the current organization (and its fetched permission set)
  // changes - lets the route guard wait out the fetch instead of judging against a still-empty
  // set on the very first navigation after login.
  private readonly readySubject = new BehaviorSubject(false);

  constructor() {
    this.organizationService.currentOrganization$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((organization) => {
      if (!organization) {
        this.grantedPermissions.set(new Set());
        this.readySubject.next(true);
        return;
      }

      this.readySubject.next(false);
      this.http
        .get<ApiSuccessResponse<MyPermissionsResponseData>>(`${environment.apiBaseUrl}/roles/my-permissions`, {
          params: { organizationId: organization.id },
        })
        .pipe(
          map((response) => new Set(response.data.permissions)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (permissions) => {
            this.grantedPermissions.set(permissions);
            this.readySubject.next(true);
          },
          error: () => {
            this.grantedPermissions.set(new Set());
            this.readySubject.next(true);
          },
        });
    });
  }

  can(module: ModuleCode, action: PermissionAction): boolean {
    return this.grantedPermissions().has(`${module}:${action}`);
  }

  /** Resolves once the permission set for the current organization has finished loading - used
   * by the route guard so it judges against real data instead of the still-empty initial set. */
  waitUntilReady(): Promise<void> {
    return firstValueFrom(
      this.readySubject.pipe(
        filter((ready) => ready),
        take(1),
        map(() => undefined),
      ),
    );
  }
}
