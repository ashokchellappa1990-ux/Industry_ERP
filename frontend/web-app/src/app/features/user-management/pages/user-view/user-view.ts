import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { UserManagementService } from '../../../../core/services/user-management.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { UserViewDetail } from '../../../../shared/models/user-management.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// role-view's/employee-view's structure.
@Component({
  selector: 'app-user-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './user-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserViewPage {
  private readonly userManagementService = inject(UserManagementService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canEdit = computed(() => this.permissionService.can('USER', 'EDIT'));

  protected readonly detail = signal<UserViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  constructor() {
    const userId = this.route.snapshot.paramMap.get('userId');

    if (!userId) {
      this.loadError.set('No user was specified to view.');
      this.loading.set(false);
      return;
    }

    this.userManagementService
      .getUserForView(userId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No user was found with the requested id.');
          } else {
            this.detail.set(detail);
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/users']);
  }

  protected async goToEdit(): Promise<void> {
    const userId = this.route.snapshot.paramMap.get('userId');
    if (userId) await this.router.navigate(['/dashboard/users', userId, 'edit']);
  }
}
