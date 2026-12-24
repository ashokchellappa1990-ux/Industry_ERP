import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { BranchService } from '../../../../core/services/branch.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { BranchViewDetail } from '../../../../shared/models/branch.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), separate from the
// branch list page's own minimal inline expansion - this is where every resolved detail, grouped
// into labelled subsections, actually lives. Mirrors organization-view's structure exactly.
@Component({
  selector: 'app-branch-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './branch-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BranchViewPage {
  private readonly branchService = inject(BranchService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canEdit = computed(() => this.permissionService.can('BRANCH', 'EDIT'));

  protected readonly detail = signal<BranchViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  constructor() {
    const branchId = this.route.snapshot.paramMap.get('branchId');

    if (!branchId) {
      this.loadError.set('No branch was specified to view.');
      this.loading.set(false);
      return;
    }

    this.branchService
      .getBranchForView(branchId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No branch was found with the requested id.');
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
    await this.router.navigate(['/dashboard/branches']);
  }

  protected async goToEdit(): Promise<void> {
    const branchId = this.route.snapshot.paramMap.get('branchId');
    if (branchId) await this.router.navigate(['/dashboard/branches', branchId, 'edit']);
  }
}
