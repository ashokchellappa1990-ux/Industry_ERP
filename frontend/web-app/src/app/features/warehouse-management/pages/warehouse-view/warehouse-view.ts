import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { WarehouseViewDetail } from '../../../../shared/models/warehouse.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), separate from the
// warehouse list page's own minimal inline expansion - mirrors branch-view's structure exactly.
@Component({
  selector: 'app-warehouse-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './warehouse-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseViewPage {
  private readonly warehouseService = inject(WarehouseService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<WarehouseViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('WAREHOUSE', 'EDIT'));

  constructor() {
    const warehouseId = this.route.snapshot.paramMap.get('warehouseId');

    if (!warehouseId) {
      this.loadError.set('No warehouse was specified to view.');
      this.loading.set(false);
      return;
    }

    this.warehouseService
      .getWarehouseForView(warehouseId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No warehouse was found with the requested id.');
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
    await this.router.navigate(['/dashboard/warehouses']);
  }

  protected async goToEdit(): Promise<void> {
    const warehouseId = this.route.snapshot.paramMap.get('warehouseId');
    if (warehouseId) await this.router.navigate(['/dashboard/warehouses', warehouseId, 'edit']);
  }
}
