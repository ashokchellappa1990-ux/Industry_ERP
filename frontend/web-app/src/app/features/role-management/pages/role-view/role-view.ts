import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PermissionService } from '../../../../core/services/permission.service';
import { RoleService } from '../../../../core/services/role.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { PermissionActionCode, PermissionModuleGroup, RoleViewDetail } from '../../../../shared/models/role.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// Same fixed action vocabulary as role-setup's matrix, rendered here disabled/read-only.
const ACTION_COLUMNS: { code: PermissionActionCode; label: string }[] = [
  { code: 'VIEW', label: 'View' },
  { code: 'CREATE', label: 'Create' },
  { code: 'EDIT', label: 'Edit' },
  { code: 'STATUS_TOGGLE', label: 'Activate/Deactivate' },
];

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// discount-view's/supplier-view's structure, plus a read-only rendering of the permission matrix.
@Component({
  selector: 'app-role-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './role-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleViewPage {
  private readonly roleService = inject(RoleService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canEdit = computed(() => this.permissionService.can('ROLE', 'EDIT'));

  protected readonly actionColumns = ACTION_COLUMNS;

  protected readonly detail = signal<RoleViewDetail | null>(null);
  protected readonly permissionCatalog = signal<PermissionModuleGroup[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly grantedPermissionSet = computed(() => new Set(this.detail()?.grantedPermissionIds ?? []));

  constructor() {
    const roleId = this.route.snapshot.paramMap.get('roleId');

    if (!roleId) {
      this.loadError.set('No role was specified to view.');
      this.loading.set(false);
      return;
    }

    forkJoin({
      detail: this.roleService.getRoleForView(roleId),
      catalog: this.roleService.getPermissionCatalog(),
    })
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ({ detail, catalog }) => {
          if (!detail) {
            this.loadError.set('No role was found with the requested id.');
          } else {
            this.detail.set(detail);
            this.permissionCatalog.set(catalog);
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected isGranted(permissionId: string): boolean {
    return this.grantedPermissionSet().has(permissionId);
  }

  protected findAction(group: PermissionModuleGroup, code: PermissionActionCode) {
    return group.actions.find((action) => action.actionCode === code) ?? null;
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/roles']);
  }

  protected async goToEdit(): Promise<void> {
    const roleId = this.route.snapshot.paramMap.get('roleId');
    if (roleId) await this.router.navigate(['/dashboard/roles', roleId, 'edit']);
  }
}
