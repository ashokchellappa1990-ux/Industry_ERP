import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DiscountService } from '../../../../core/services/discount.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { DiscountScope, DiscountViewDetail } from '../../../../shared/models/discount.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

const SCOPE_LABELS: Record<DiscountScope, string> = {
  general: 'General (all customers, all products)',
  customer: 'Customer (one customer, all products)',
  item: 'Item (all customers, one product)',
  customer_item: 'Customer + Item (one customer, one product)',
};

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// supplier-view's/branch-view's structure.
@Component({
  selector: 'app-discount-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './discount-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscountViewPage {
  private readonly discountService = inject(DiscountService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<DiscountViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('DISCOUNT', 'EDIT'));

  constructor() {
    const discountId = this.route.snapshot.paramMap.get('discountId');

    if (!discountId) {
      this.loadError.set('No discount was specified to view.');
      this.loading.set(false);
      return;
    }

    this.discountService
      .getDiscountForView(discountId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No discount was found with the requested id.');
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

  protected scopeLabel(scope: DiscountScope): string {
    return SCOPE_LABELS[scope];
  }

  protected valueDisplay(detail: DiscountViewDetail): string {
    return detail.discountValueType === 'percentage' ? `${detail.discountValue} %` : `${detail.discountValue} ${detail.currencyCode ?? ''}`.trim();
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/discounts']);
  }

  protected async goToEdit(): Promise<void> {
    const discountId = this.route.snapshot.paramMap.get('discountId');
    if (discountId) await this.router.navigate(['/dashboard/discounts', discountId, 'edit']);
  }
}
