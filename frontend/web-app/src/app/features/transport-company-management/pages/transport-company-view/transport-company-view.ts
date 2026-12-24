import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { TransportCompanyService } from '../../../../core/services/transport-company.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { TransportCompanyViewDetail } from '../../../../shared/models/transport-company.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// discount-view's/supplier-view's structure.
@Component({
  selector: 'app-transport-company-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './transport-company-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransportCompanyViewPage {
  private readonly transportCompanyService = inject(TransportCompanyService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly detail = signal<TransportCompanyViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('TRANSPORT_COMPANY', 'EDIT'));

  constructor() {
    const transportCompanyId = this.route.snapshot.paramMap.get('transportCompanyId');

    if (!transportCompanyId) {
      this.loadError.set('No transport company was specified to view.');
      this.loading.set(false);
      return;
    }

    this.transportCompanyService
      .getTransportCompanyForView(transportCompanyId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No transport company was found with the requested id.');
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
    await this.router.navigate(['/dashboard/transport-companies']);
  }

  protected async goToEdit(): Promise<void> {
    const transportCompanyId = this.route.snapshot.paramMap.get('transportCompanyId');
    if (transportCompanyId) await this.router.navigate(['/dashboard/transport-companies', transportCompanyId, 'edit']);
  }
}
