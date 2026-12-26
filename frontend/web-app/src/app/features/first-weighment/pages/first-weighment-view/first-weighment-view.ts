import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FirstWeighmentService } from '../../../../core/services/first-weighment.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { WeighmentTokenPrintService } from '../../../../core/services/weighment-token-print.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { FirstWeighmentDetail } from '../../../../shared/models/first-weighment.model';
import type { GateEntryStatus } from '../../../../shared/models/gate-entry.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

const STATUS_LABELS: Record<GateEntryStatus, string> = {
  WAITING: 'Waiting',
  INSIDE_FACTORY: 'Inside Factory',
  LOADING: 'Loading',
  COMPLETED: 'Loading Completed',
  EXITED: 'Exited',
};

// A dedicated, full-page read view (breadcrumb + page header + Back/Edit/Print Token buttons),
// mirroring branch-view's own structure exactly - see AGENTS.md rule 6.
@Component({
  selector: 'app-first-weighment-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './first-weighment-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirstWeighmentViewPage {
  private readonly firstWeighmentService = inject(FirstWeighmentService);
  private readonly permissionService = inject(PermissionService);
  private readonly tokenPrintService = inject(WeighmentTokenPrintService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canEdit = computed(() => this.permissionService.can('FIRST_WEIGHMENT', 'EDIT'));

  protected readonly detail = signal<FirstWeighmentDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isPrinting = signal(false);

  protected readonly partyLabel = computed(() => (this.detail()?.entryType === 'DISPATCH' ? 'Customer' : 'Supplier'));
  protected readonly partyName = computed(() => this.detail()?.customerName ?? this.detail()?.supplierName ?? '—');
  protected readonly weightLabel = computed(() => (this.detail()?.entryType === 'DISPATCH' ? 'Tare Weight (kg)' : 'Gross Weight (kg)'));
  protected readonly weightValue = computed(() => {
    const detail = this.detail();
    if (!detail) return '—';
    const value = detail.entryType === 'DISPATCH' ? detail.tareWeight : detail.grossWeight;
    return value === null ? '—' : String(value);
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');

    if (!id) {
      this.loadError.set('No first weighment was specified to view.');
      this.loading.set(false);
      return;
    }

    this.firstWeighmentService
      .getDetail(id)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected statusLabel(status: GateEntryStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/first-weighments']);
  }

  protected async goToEdit(): Promise<void> {
    const detail = this.detail();
    if (detail) await this.router.navigate(['/dashboard/first-weighments', detail.id, 'edit']);
  }

  protected async printToken(): Promise<void> {
    const detail = this.detail();
    if (!detail) return;

    this.isPrinting.set(true);
    try {
      await this.tokenPrintService.printToken({
        organizationName: detail.organizationName,
        itemName: detail.itemName,
        tokenNo: detail.gateEntryNo,
        refNo: detail.weightSlipRefNumber,
        entryDateTime: detail.entryDateTime,
        partyLabel: detail.entryType === 'DISPATCH' ? 'Customer' : 'Supplier',
        partyName: detail.customerName ?? detail.supplierName,
        vehicleNo: detail.vehicleNo,
        emptyWeight: detail.tareWeight,
        loadWeight: detail.grossWeight,
        netWeight: detail.supplierSlipNetWeight,
      });
    } finally {
      this.isPrinting.set(false);
    }
  }
}
