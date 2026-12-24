import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { SupplierViewDetail } from '../../../../shared/models/supplier.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), separate from the
// supplier list page's own minimal inline expansion - this is where every resolved detail,
// grouped into labelled subsections, actually lives. Mirrors branch-view's structure exactly.
@Component({
  selector: 'app-supplier-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './supplier-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierViewPage {
  private readonly supplierService = inject(SupplierService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<SupplierViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('SUPPLIER', 'EDIT'));

  constructor() {
    const supplierId = this.route.snapshot.paramMap.get('supplierId');

    if (!supplierId) {
      this.loadError.set('No supplier was specified to view.');
      this.loading.set(false);
      return;
    }

    this.supplierService
      .getSupplierForView(supplierId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No supplier was found with the requested id.');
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
    await this.router.navigate(['/dashboard/suppliers']);
  }

  protected async goToEdit(): Promise<void> {
    const supplierId = this.route.snapshot.paramMap.get('supplierId');
    if (supplierId) await this.router.navigate(['/dashboard/suppliers', supplierId, 'edit']);
  }
}
