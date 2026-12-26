import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FirstWeighmentService } from '../../../../core/services/first-weighment.service';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { FirstWeighmentDetail } from '../../../../shared/models/first-weighment.model';
import type { GateEntryStatus } from '../../../../shared/models/gate-entry.model';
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

// A dedicated edit page (rather than reusing the "new" page's eligible-gate-entry-driven form) -
// an already-recorded weighment is no longer in the eligible list by definition, so it needs its
// own, simpler load-by-id flow instead of the "new" page's pending-list lookup.
@Component({
  selector: 'app-first-weighment-edit-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './first-weighment-edit.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirstWeighmentEditPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly firstWeighmentService = inject(FirstWeighmentService);
  private readonly platformService = inject(PlatformService);
  private readonly storageLocationService = inject(StorageLocationService);
  private readonly itemService = inject(ItemService);
  private readonly organizationService = inject(OrganizationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;
  protected readonly weighmentId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly form = this.formBuilder.nonNullable.group({
    itemId: [''],
    weighbridgeId: [''],
    tareWeight: [''],
    grossWeight: [''],
    operator: [''],
    supplierSlipNetWeight: [''],
    weightSlipRefNumber: [''],
    inventoryMovementAreaId: [''],
    remarks: [''],
  });

  protected readonly detail = signal<FirstWeighmentDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly weighbridgeOptions = signal<SelectOption[]>([]);
  protected readonly storageLocationOptions = signal<SelectOption[]>([]);
  protected readonly itemOptions = signal<SelectOption[]>([]);

  protected readonly isDispatch = computed(() => this.detail()?.entryType === 'DISPATCH');
  protected readonly isRawMaterial = computed(() => this.detail()?.entryType === 'RAW_MATERIAL');

  constructor() {
    this.loadWeighbridgeOptions();

    this.organizationService.currentOrganization$.pipe(takeUntilDestroyed()).subscribe((organization) => {
      if (organization) {
        this.loadItemOptions(organization.id);
      } else {
        this.itemOptions.set([]);
      }
    });

    if (!this.weighmentId) {
      this.loadError.set('No first weighment was specified to edit.');
      this.loading.set(false);
      return;
    }

    this.firstWeighmentService
      .getDetail(this.weighmentId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          this.form.patchValue({
            itemId: detail.itemId ?? '',
            weighbridgeId: detail.weighbridgeId ?? '',
            tareWeight: detail.tareWeight !== null ? String(detail.tareWeight) : '',
            grossWeight: detail.grossWeight !== null ? String(detail.grossWeight) : '',
            operator: detail.operator ?? '',
            supplierSlipNetWeight: detail.supplierSlipNetWeight !== null ? String(detail.supplierSlipNetWeight) : '',
            weightSlipRefNumber: detail.weightSlipRefNumber ?? '',
            inventoryMovementAreaId: detail.inventoryMovementStorageLocationId ?? '',
            remarks: detail.remarks ?? '',
          });
          this.loadStorageLocationOptions(detail.branchId);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected async goToView(): Promise<void> {
    await this.router.navigate(['/dashboard/first-weighments', this.weighmentId, 'view']);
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

  private loadItemOptions(organizationId: string): void {
    this.itemService
      .listItems({ filters: { organizationId, itemStatus: 'active' }, sortColumn: 'itemName', sortDirection: 'asc', page: 1, pageSize: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => this.itemOptions.set(result.items.map((item) => ({ value: item.id, label: `${item.itemCode} - ${item.itemName}` }))),
        error: () => this.itemOptions.set([]),
      });
  }

  private loadStorageLocationOptions(branchId: string): void {
    this.storageLocationService
      .listActiveByBranch(branchId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (locations) => this.storageLocationOptions.set(locations.map((location) => ({ value: location.id, label: location.storageLocationName }))),
        error: () => this.storageLocationOptions.set([]),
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
      const updated = await this.firstWeighmentService.updateFirstWeighment(this.weighmentId, {
        itemId: value.itemId || undefined,
        weighbridgeId: value.weighbridgeId || undefined,
        tareWeight: value.tareWeight ? Number(value.tareWeight) : undefined,
        grossWeight: value.grossWeight ? Number(value.grossWeight) : undefined,
        operator: value.operator || undefined,
        supplierSlipNetWeight: value.supplierSlipNetWeight ? Number(value.supplierSlipNetWeight) : undefined,
        weightSlipRefNumber: value.weightSlipRefNumber || undefined,
        inventoryMovementStorageLocationId: value.inventoryMovementAreaId || undefined,
        remarks: value.remarks || undefined,
      });
      await this.router.navigate(['/dashboard/first-weighments', updated.id, 'view']);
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
