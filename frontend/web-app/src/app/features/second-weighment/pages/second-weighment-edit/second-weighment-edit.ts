import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PlatformService } from '../../../../core/services/platform.service';
import { SecondWeighmentService } from '../../../../core/services/second-weighment.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { GateEntryStatus } from '../../../../shared/models/gate-entry.model';
import type { SecondWeighmentDetail } from '../../../../shared/models/second-weighment.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

const DECIMAL_CHAR_PATTERN = /[0-9.]/;
const WEIGHBRIDGE_MASTER_TYPE = 'WEIGHBRIDGE';

const STATUS_LABELS: Record<GateEntryStatus, string> = {
  WAITING: 'Waiting',
  INSIDE_FACTORY: 'Inside Factory',
  LOADING: 'Loading',
  COMPLETED: 'Loading Completed',
  EXITED: 'Exited',
};

// A dedicated edit page, mirroring first-weighment-edit's own reasoning exactly (see its own
// header comment) - see AGENTS.md rule 6.
@Component({
  selector: 'app-second-weighment-edit-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './second-weighment-edit.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondWeighmentEditPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly secondWeighmentService = inject(SecondWeighmentService);
  private readonly platformService = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;
  protected readonly weighmentId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly form = this.formBuilder.nonNullable.group({
    weighbridgeId: [''],
    tareWeight: [''],
    grossWeight: [''],
    operator: [''],
    remarks: [''],
  });

  protected readonly detail = signal<SecondWeighmentDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly weighbridgeOptions = signal<SelectOption[]>([]);

  protected readonly isDispatch = computed(() => this.detail()?.entryType === 'DISPATCH');
  protected readonly isRawMaterial = computed(() => this.detail()?.entryType === 'RAW_MATERIAL');

  constructor() {
    this.loadWeighbridgeOptions();

    if (!this.weighmentId) {
      this.loadError.set('No second weighment was specified to edit.');
      this.loading.set(false);
      return;
    }

    this.secondWeighmentService
      .getDetail(this.weighmentId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.form.patchValue({
            weighbridgeId: detail.weighbridgeId ?? '',
            tareWeight: detail.tareWeight !== null ? String(detail.tareWeight) : '',
            grossWeight: detail.grossWeight !== null ? String(detail.grossWeight) : '',
            operator: detail.operator ?? '',
            remarks: detail.remarks ?? '',
          });
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected async goToView(): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments', this.weighmentId, 'view']);
  }

  private loadWeighbridgeOptions(): void {
    this.platformService
      .getMasters(WEIGHBRIDGE_MASTER_TYPE)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (masters) => this.weighbridgeOptions.set(masters.map((master) => ({ value: master.id, label: master.masterName }))),
        error: () => this.weighbridgeOptions.set([]),
      });
  }

  protected summaryItems(): { label: string; value: string; highlight?: boolean }[] {
    const detail = this.detail();
    if (!detail) return [];

    return [
      { label: 'Gate Entry No', value: detail.gateEntryNo, highlight: true },
      { label: 'Entry Type', value: detail.entryType === 'DISPATCH' ? 'Dispatch' : 'Raw Material' },
      { label: 'Vehicle No', value: detail.vehicleNo, highlight: true },
      { label: detail.entryType === 'DISPATCH' ? 'Customer' : 'Supplier', value: detail.customerName ?? detail.supplierName ?? '—' },
      { label: 'Transporter', value: detail.transportCompanyName ?? '—' },
      { label: 'Arrival Time', value: new Date(detail.entryDateTime).toLocaleString() },
      { label: 'Gate Status', value: STATUS_LABELS[detail.gateEntryStatus] ?? detail.gateEntryStatus },
    ];
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.form.invalid || !this.weighmentId) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.isSubmitting.set(true);

    try {
      const updated = await this.secondWeighmentService.updateSecondWeighment(this.weighmentId, {
        weighbridgeId: value.weighbridgeId || undefined,
        tareWeight: value.tareWeight ? Number(value.tareWeight) : undefined,
        grossWeight: value.grossWeight ? Number(value.grossWeight) : undefined,
        operator: value.operator || undefined,
        remarks: value.remarks || undefined,
      });
      await this.router.navigate(['/dashboard/second-weighments', updated.id, 'view']);
    } catch (error) {
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);
      for (const fieldErr of details.fieldErrors) {
        const control = this.form.get(fieldErr.field);
        if (control) {
          control.setErrors({ server: fieldErr.message });
          control.markAsTouched();
        }
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
