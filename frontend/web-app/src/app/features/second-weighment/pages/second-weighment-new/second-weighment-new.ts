import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/authentication/auth.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { SecondWeighmentService } from '../../../../core/services/second-weighment.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { GateEntryStatus } from '../../../../shared/models/gate-entry.model';
import type { SecondWeighmentEligibleGateEntry } from '../../../../shared/models/second-weighment.model';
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

@Component({
  selector: 'app-second-weighment-new-page',
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PageHeaderComponent,
    AppLoaderComponent,
    ModalComponent,
  ],
  templateUrl: './second-weighment-new.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondWeighmentNewPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly secondWeighmentService = inject(SecondWeighmentService);
  private readonly platformService = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly gateEntryId = input<string>();

  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    gateEntryId: ['', [Validators.required]],
    weighbridgeId: [''],
    tareWeight: [''],
    grossWeight: [''],
    operator: [''],
    remarks: [''],
  });

  protected readonly eligibleGateEntries = signal<SecondWeighmentEligibleGateEntry[]>([]);
  protected readonly loadingGateEntries = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedWeighmentNo = signal<string | null>(null);
  protected readonly savedWeighmentId = signal<string | null>(null);
  protected readonly savedNetWeight = signal<number | null>(null);
  protected readonly weighbridgeOptions = signal<SelectOption[]>([]);

  private readonly gateEntryIdValue = toSignal(this.form.controls.gateEntryId.valueChanges, {
    initialValue: this.form.controls.gateEntryId.value,
  });

  protected readonly selectedGateEntry = computed<SecondWeighmentEligibleGateEntry | null>(() => {
    const gateEntryId = this.gateEntryIdValue();
    return this.eligibleGateEntries().find((entry) => entry.id === gateEntryId) ?? null;
  });

  protected readonly isDispatch = computed(() => this.selectedGateEntry()?.entryType === 'DISPATCH');
  protected readonly isRawMaterial = computed(() => this.selectedGateEntry()?.entryType === 'RAW_MATERIAL');

  protected readonly modalTitle = computed(() => (this.savedSuccessfully() ? 'Second Weighment Recorded' : 'Confirm Second Weighment'));

  constructor() {
    this.loadEligibleGateEntries();
    this.loadWeighbridgeOptions();

    const currentUserName = this.authService.currentUser()?.fullName;
    if (currentUserName) {
      this.form.controls.operator.setValue(currentUserName);
    }

    effect(() => {
      const presetGateEntryId = this.gateEntryId();
      if (presetGateEntryId) {
        this.form.controls.gateEntryId.setValue(presetGateEntryId);
      }
    });
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments']);
  }

  private loadEligibleGateEntries(): void {
    this.loadingGateEntries.set(true);
    this.secondWeighmentService
      .listEligibleGateEntries({ filters: {}, page: 1, pageSize: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.eligibleGateEntries.set(result.items);
          this.loadingGateEntries.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.serverError.set(extractApiError(error).message);
          this.loadingGateEntries.set(false);
        },
      });
  }

  private loadWeighbridgeOptions(): void {
    this.platformService
      .getMasters(WEIGHBRIDGE_MASTER_TYPE)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (masters) => {
          this.weighbridgeOptions.set(masters.map((master) => ({ value: master.id, label: master.masterName })));
          if (masters.length === 1 && !this.form.controls.weighbridgeId.value) {
            this.form.controls.weighbridgeId.setValue(masters[0].id);
          }
        },
        error: () => this.weighbridgeOptions.set([]),
      });
  }

  protected summaryItems(): { label: string; value: string; highlight?: boolean }[] {
    const gateEntry = this.selectedGateEntry();
    if (!gateEntry) return [];

    return [
      { label: 'Gate Entry No', value: gateEntry.gateEntryNo, highlight: true },
      { label: 'Entry Type', value: gateEntry.entryType === 'DISPATCH' ? 'Dispatch' : 'Raw Material' },
      { label: 'Vehicle No', value: gateEntry.vehicleNo, highlight: true },
      { label: gateEntry.entryType === 'DISPATCH' ? 'Customer' : 'Supplier', value: gateEntry.customerName ?? gateEntry.supplierName ?? '—' },
      { label: 'Transporter', value: gateEntry.transportCompanyName ?? '—' },
      { label: 'Arrival Time', value: new Date(gateEntry.entryDateTime).toLocaleString() },
      { label: 'Gate Status', value: STATUS_LABELS[gateEntry.gateEntryStatus] ?? gateEntry.gateEntryStatus },
    ];
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // The form is reset (not navigated away from) after a successful submit, so another
    // weighment can be recorded right away without leaving the page - reset this too, or the
    // modal would instantly show the PREVIOUS submission's success state instead of a fresh review.
    this.savedSuccessfully.set(false);
    this.confirmationOpen.set(true);
  }

  protected closeConfirmation(): void {
    this.confirmationOpen.set(false);
  }

  protected async confirmAndSubmit(): Promise<void> {
    await this.onSubmit();
  }

  protected confirmationSummary(): { label: string; value: string }[] {
    const gateEntry = this.selectedGateEntry();
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? '—';
    const isDispatch = gateEntry?.entryType === 'DISPATCH';

    const summary: { label: string; value: string }[] = [
      { label: 'Gate Entry No', value: gateEntry?.gateEntryNo ?? '—' },
      { label: 'Vehicle No', value: gateEntry?.vehicleNo ?? '—' },
      { label: isDispatch ? 'Customer' : 'Supplier', value: gateEntry?.customerName ?? gateEntry?.supplierName ?? '—' },
      { label: 'Weighbridge', value: value.weighbridgeId ? findLabel(this.weighbridgeOptions(), value.weighbridgeId) : '—' },
      { label: isDispatch ? 'Gross Weight (kg)' : 'Tare Weight (kg)', value: (isDispatch ? value.grossWeight : value.tareWeight) || '—' },
      { label: 'Operator', value: value.operator || '—' },
    ];

    if (value.remarks) {
      summary.push({ label: 'Remarks', value: value.remarks });
    }

    return summary;
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.form.invalid) {
      this.confirmationOpen.set(false);
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    this.isSubmitting.set(true);

    try {
      const created = await this.secondWeighmentService.createSecondWeighment({
        gateEntryId: value.gateEntryId,
        weighbridgeId: value.weighbridgeId || undefined,
        tareWeight: value.tareWeight ? Number(value.tareWeight) : undefined,
        grossWeight: value.grossWeight ? Number(value.grossWeight) : undefined,
        operator: value.operator || undefined,
        remarks: value.remarks || undefined,
      });
      this.savedWeighmentNo.set(created.weighmentNo);
      this.savedWeighmentId.set(created.id);
      this.savedNetWeight.set(created.netWeight);
      this.savedSuccessfully.set(true);
      this.form.reset({
        gateEntryId: '',
        weighbridgeId: '',
        tareWeight: '',
        grossWeight: '',
        operator: this.authService.currentUser()?.fullName ?? '',
        remarks: '',
      });
      const weighbridges = this.weighbridgeOptions();
      if (weighbridges.length === 1) {
        this.form.controls.weighbridgeId.setValue(weighbridges[0].value);
      }
      this.loadEligibleGateEntries();
    } catch (error) {
      this.confirmationOpen.set(false);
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

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments']);
  }

  protected async goToViewAfterSave(): Promise<void> {
    const id = this.savedWeighmentId();
    if (id) await this.router.navigate(['/dashboard/second-weighments', id, 'view']);
  }

  protected async goToDashboardAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard']);
  }
}
