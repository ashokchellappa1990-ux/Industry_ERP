import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerService } from '../../../../core/services/customer.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CustomerViewDetail } from '../../../../shared/models/customer.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), separate from the
// customer list page's own minimal inline expansion - this is where every resolved detail,
// grouped into labelled subsections, actually lives. Mirrors supplier-view's structure exactly.
@Component({
  selector: 'app-customer-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './customer-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerViewPage {
  private readonly customerService = inject(CustomerService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<CustomerViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('CUSTOMER', 'EDIT'));

  constructor() {
    const customerId = this.route.snapshot.paramMap.get('customerId');

    if (!customerId) {
      this.loadError.set('No customer was specified to view.');
      this.loading.set(false);
      return;
    }

    this.customerService
      .getCustomerForView(customerId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No customer was found with the requested id.');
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
    await this.router.navigate(['/dashboard/customers']);
  }

  protected async goToEdit(): Promise<void> {
    const customerId = this.route.snapshot.paramMap.get('customerId');
    if (customerId) await this.router.navigate(['/dashboard/customers', customerId, 'edit']);
  }
}
