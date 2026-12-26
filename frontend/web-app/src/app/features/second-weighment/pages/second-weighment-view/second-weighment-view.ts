import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { SecondWeighmentService } from '../../../../core/services/second-weighment.service';
import { WeighmentTokenPrintService } from '../../../../core/services/weighment-token-print.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { GateEntryStatus } from '../../../../shared/models/gate-entry.model';
import type { SecondWeighmentDetail } from '../../../../shared/models/second-weighment.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

const STATUS_LABELS: Record<GateEntryStatus, string> = {
  WAITING: 'Waiting',
  INSIDE_FACTORY: 'Inside Factory',
  LOADING: 'Loading',
  COMPLETED: 'Loading Completed',
  EXITED: 'Exited',
};

// Mirrors first-weighment-view's own structure exactly - see AGENTS.md rule 6.
@Component({
  selector: 'app-second-weighment-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './second-weighment-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondWeighmentViewPage {
  private readonly secondWeighmentService = inject(SecondWeighmentService);
  private readonly permissionService = inject(PermissionService);
  private readonly tokenPrintService = inject(WeighmentTokenPrintService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canEdit = computed(() => this.permissionService.can('SECOND_WEIGHMENT', 'EDIT'));

  protected readonly detail = signal<SecondWeighmentDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isPrinting = signal(false);

  protected readonly partyLabel = computed(() => (this.detail()?.entryType === 'DISPATCH' ? 'Customer' : 'Supplier'));
  protected readonly partyName = computed(() => this.detail()?.customerName ?? this.detail()?.supplierName ?? '—');
  protected readonly weightLabel = computed(() => (this.detail()?.entryType === 'DISPATCH' ? 'Gross Weight (kg)' : 'Tare Weight (kg)'));
  protected readonly weightValue = computed(() => {
    const detail = this.detail();
    if (!detail) return '—';
    const value = detail.entryType === 'DISPATCH' ? detail.grossWeight : detail.tareWeight;
    return value === null ? '—' : String(value);
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');

    if (!id) {
      this.loadError.set('No second weighment was specified to view.');
      this.loading.set(false);
      return;
    }

    this.secondWeighmentService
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
    await this.router.navigate(['/dashboard/second-weighments']);
  }

  protected async goToEdit(): Promise<void> {
    const detail = this.detail();
    if (detail) await this.router.navigate(['/dashboard/second-weighments', detail.id, 'edit']);
  }

  protected async printToken(): Promise<void> {
    const detail = this.detail();
    if (!detail) return;

    this.isPrinting.set(true);
    try {
      await this.tokenPrintService.printToken({
        organizationName: detail.organizationName,
        itemName: null,
        tokenNo: detail.gateEntryNo,
        refNo: null,
        entryDateTime: detail.entryDateTime,
        partyLabel: detail.entryType === 'DISPATCH' ? 'Customer' : 'Supplier',
        partyName: detail.customerName ?? detail.supplierName,
        vehicleNo: detail.vehicleNo,
        emptyWeight: detail.tareWeight,
        loadWeight: detail.grossWeight,
        netWeight: detail.netWeight,
      });
    } finally {
      this.isPrinting.set(false);
    }
  }
}
