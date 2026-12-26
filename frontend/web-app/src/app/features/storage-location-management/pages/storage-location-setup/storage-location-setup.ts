import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { StorageLocationEditDetail, StorageLocationOption, UpdateStorageLocationRequest } from '../../../../shared/models/storage-location.model';
import type { WarehouseOption } from '../../../../shared/models/warehouse.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const STORAGE_LOCATION_NAME_PATTERN = /^[A-Za-z0-9 .&'/-]+$/;
const STORAGE_LOCATION_CODE_PATTERN = /^[A-Z0-9_-]+$/;

const STORAGE_LOCATION_NAME_CHAR_PATTERN = /[A-Za-z0-9 .&'/-]/;
const STORAGE_LOCATION_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const CAPACITY_CHAR_PATTERN = /[0-9.]/;

export interface StorageLocationSetupTab {
  label: string;
}

const TABS: StorageLocationSetupTab[] = [
  { label: 'Organization & Branch' },
  { label: 'Storage Structure & Basic Information' },
  { label: 'Capacity & Configuration' },
  { label: 'Additional Information' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'branchId'],
  ['belongsTo', 'warehouseId', 'storageLocationCode', 'storageLocationName', 'storageLocationTypeId', 'description', 'parentStorageLocationId'],
  ['capacity', 'capacityUomId', 'inventoryTrackingEnabled', 'allowMultipleProducts', 'allowNegativeStock'],
  ['remarks', 'storageLocationStatus'],
];

// A fixed system status (a DB check constraint on storage_locations.storage_location_status), not
// a common_masters list - the same two options the storage location list page's own status filter uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const BELONGS_TO_OPTIONS: SelectOption[] = [
  { value: 'branch', label: 'Branch (direct, no warehouse)' },
  { value: 'warehouse', label: 'Warehouse' },
];

function toSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

@Component({
  selector: 'app-storage-location-setup-page',
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './storage-location-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageLocationSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly warehouseService = inject(WarehouseService);
  private readonly storageLocationService = inject(StorageLocationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly storageLocationNameCharPattern = STORAGE_LOCATION_NAME_CHAR_PATTERN;
  protected readonly storageLocationCodeCharPattern = STORAGE_LOCATION_CODE_CHAR_PATTERN;
  protected readonly capacityCharPattern = CAPACITY_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    branchId: ['', [Validators.required]],
    belongsTo: ['branch' as 'branch' | 'warehouse', [Validators.required]],
    warehouseId: [''],
    storageLocationCode: [
      '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(STORAGE_LOCATION_CODE_PATTERN)],
    ],
    storageLocationName: [
      '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(STORAGE_LOCATION_NAME_PATTERN)],
    ],
    storageLocationTypeId: ['', [Validators.required]],
    description: ['', [Validators.maxLength(500)]],
    parentStorageLocationId: [''],
    capacity: ['', [Validators.min(0)]],
    capacityUomId: [''],
    inventoryTrackingEnabled: [true],
    allowMultipleProducts: [true],
    allowNegativeStock: [false],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new storage location is always active).
    storageLocationStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly warehouses = signal<WarehouseOption[]>([]);
  protected readonly storageLocationTypes = signal<CommonMaster[]>([]);
  protected readonly capacityUoms = signal<CommonMaster[]>([]);
  protected readonly parentOptions = signal<StorageLocationOption[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly warehouseOptions = computed<SelectOption[]>(() =>
    this.warehouses().map((warehouse) => ({ value: warehouse.id, label: `${warehouse.warehouseCode} - ${warehouse.warehouseName}` })),
  );
  protected readonly storageLocationTypeOptions = computed(() => toSelectOptions(this.storageLocationTypes()));
  protected readonly capacityUomOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.capacityUoms())]);
  protected readonly parentSelectOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'No parent storage location' },
    ...this.parentOptions().map((option) => ({ value: option.id, label: `${option.storageLocationCode} - ${option.storageLocationName}` })),
  ]);
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly belongsToOptions = BELONGS_TO_OPTIONS;

  protected readonly isWarehouseScoped = computed(() => this.form.controls.belongsTo.value === 'warehouse');

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedStorageLocationName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editStorageLocationId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Storage Location'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Storage Location Updated' : 'Storage Location Created';
    return this.isEditMode() ? 'Confirm Storage Location Changes' : 'Confirm Storage Location Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode()
      ? 'Please review the details below before the changes are saved.'
      : 'Please review the details below before the storage location is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // rather than forcing an extra click on a dropdown with only one option. Skipped in edit
        // mode so this never races with applyEditDetail's own patchValue for the saved record.
        if (!this.isEditMode() && organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.loadStaticMaster('STORAGE_LOCATION_TYPE', this.storageLocationTypes);
    this.loadStaticMaster('CAPACITY_UOM', this.capacityUoms);

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.branchId.valueChanges.pipe(takeUntilDestroyed()).subscribe((branchId) => this.onBranchChange(branchId));
    this.form.controls.belongsTo.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onStorageStructureChange());
    this.form.controls.warehouseId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onStorageStructureChange());

    const routeStorageLocationId = this.route.snapshot.paramMap.get('storageLocationId');
    if (routeStorageLocationId) {
      this.isEditMode.set(true);
      this.editStorageLocationId.set(routeStorageLocationId);
      this.loadingEditDetail.set(true);
      this.editModeReady = this.initializeEditMode(routeStorageLocationId);
    }
  }

  private editModeReady?: Promise<void>;

  private async initializeEditMode(storageLocationId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.storageLocationService.getStorageLocationForEdit(storageLocationId));
      if (!detail) {
        this.serverError.set('No storage location was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: StorageLocationEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        belongsTo: detail.warehouseId ? 'warehouse' : 'branch',
        storageLocationCode: detail.storageLocationCode,
        storageLocationName: detail.storageLocationName,
        storageLocationTypeId: detail.storageLocationTypeId,
        description: detail.description ?? '',
        capacity: detail.capacity !== undefined ? String(detail.capacity) : '',
        inventoryTrackingEnabled: detail.inventoryTrackingEnabled,
        allowMultipleProducts: detail.allowMultipleProducts,
        allowNegativeStock: detail.allowNegativeStock,
        remarks: detail.remarks ?? '',
        storageLocationStatus: detail.storageLocationStatus,
      },
      { emitEvent: false },
    );

    await this.loadBranchOptions(detail.organizationId);
    this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });

    if (detail.warehouseId) {
      await this.loadWarehouseOptions(detail.branchId);
      this.form.controls.warehouseId.setValue(detail.warehouseId, { emitEvent: false });
    }

    await this.loadParentOptions(detail.branchId, detail.warehouseId ?? null);
    this.form.controls.parentStorageLocationId.setValue(detail.parentStorageLocationId ?? '', { emitEvent: false });
    this.form.controls.capacityUomId.setValue(detail.capacityUomId ?? '', { emitEvent: false });

    // The current record can never be its own parent - exclude it from the loaded options.
    this.parentOptions.update((options) => options.filter((option) => option.id !== detail.id));
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((masters) => target.set(masters));
  }

  private async loadBranchOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.branches.set([]);
      return;
    }
    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organizationId));
    this.branches.set(branches);
  }

  private async loadWarehouseOptions(branchId: string): Promise<void> {
    if (!branchId) {
      this.warehouses.set([]);
      return;
    }
    const warehouses = await firstValueFrom(this.warehouseService.listActiveByBranch(branchId));
    this.warehouses.set(warehouses);
  }

  private async loadParentOptions(branchId: string, warehouseId: string | null): Promise<void> {
    if (!branchId) {
      this.parentOptions.set([]);
      return;
    }
    const options = warehouseId
      ? await firstValueFrom(this.storageLocationService.listActiveByWarehouse(warehouseId))
      : await firstValueFrom(this.storageLocationService.listActiveByBranch(branchId));
    this.parentOptions.set(options);
  }

  private onOrganizationChange(organizationId: string): void {
    const previousBranch = this.form.controls.branchId.value;
    if (previousBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    void this.loadBranchOptions(organizationId);
  }

  private onBranchChange(branchId: string): void {
    const previousWarehouse = this.form.controls.warehouseId.value;
    if (previousWarehouse) {
      this.form.controls.warehouseId.setValue('', { emitEvent: false });
    }
    void this.loadWarehouseOptions(branchId);
    // warehouseId's own valueChanges won't fire here (it was reset with emitEvent: false above),
    // so the parent-options reload has to be triggered explicitly on every branch change too.
    this.onStorageStructureChange();
  }

  private onStorageStructureChange(): void {
    const previousParent = this.form.controls.parentStorageLocationId.value;
    if (previousParent) {
      this.form.controls.parentStorageLocationId.setValue('', { emitEvent: false });
    }

    const branchId = this.form.controls.branchId.value;
    const belongsTo = this.form.controls.belongsTo.value;
    const warehouseId = belongsTo === 'warehouse' ? this.form.controls.warehouseId.value : null;

    // Only a warehouse-scoped location requires a selected warehouse before parent options can
    // be meaningfully scoped - a branch-level location can load parent options as soon as a
    // branch is chosen.
    if (belongsTo === 'warehouse' && !warehouseId) {
      this.parentOptions.set([]);
      return;
    }

    void this.loadParentOptions(branchId, warehouseId);
  }

  protected belongsToIdError(): string | null {
    return this.fieldError(this.form.controls.belongsTo, { required: 'Please select Branch or Warehouse' });
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected branchIdError(): string | null {
    return this.fieldError(this.form.controls.branchId, { required: 'Please select a branch' });
  }

  protected warehouseIdError(): string | null {
    const control = this.form.controls.warehouseId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.isWarehouseScoped() && !control.value) return 'Please select a warehouse';
    return null;
  }

  protected storageLocationCodeError(): string | null {
    return this.fieldError(this.form.controls.storageLocationCode, {
      required: 'Storage Location Code is required',
      minlength: 'Storage Location Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected storageLocationNameError(): string | null {
    return this.fieldError(this.form.controls.storageLocationName, {
      required: 'Storage Location Name is required',
      minlength: 'Storage Location Name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and & . - ' / are allowed",
    });
  }

  protected storageLocationTypeIdError(): string | null {
    return this.fieldError(this.form.controls.storageLocationTypeId, { required: 'Please select a storage location type' });
  }

  protected capacityError(): string | null {
    const control = this.form.controls.capacity;
    if (!control || !(control.touched || control.dirty) || !control.invalid) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    return 'Capacity cannot be negative';
  }

  protected async goToStorageLocationList(): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations']);
  }

  private buildRequest(): UpdateStorageLocationRequest {
    const value = this.form.getRawValue();

    return {
      organizationId: value.organizationId,
      branchId: value.branchId,
      warehouseId: value.belongsTo === 'warehouse' ? value.warehouseId : undefined,
      storageLocationCode: value.storageLocationCode,
      storageLocationName: value.storageLocationName,
      storageLocationTypeId: value.storageLocationTypeId,
      description: value.description || undefined,
      parentStorageLocationId: value.parentStorageLocationId || undefined,
      capacity: value.capacity ? Number(value.capacity) : undefined,
      capacityUomId: value.capacityUomId || undefined,
      inventoryTrackingEnabled: value.inventoryTrackingEnabled,
      allowMultipleProducts: value.allowMultipleProducts,
      allowNegativeStock: value.allowNegativeStock,
      remarks: value.remarks || undefined,
      storageLocationStatus: this.isEditMode() ? value.storageLocationStatus : undefined,
    };
  }

  private static readonly SERVER_FIELD_MAP: Record<string, string> = {
    warehouseId: 'warehouseId',
    parentStorageLocationId: 'parentStorageLocationId',
  };

  private resolveControl(field: string) {
    const mapped = StorageLocationSetupPage.SERVER_FIELD_MAP[field] ?? field;
    return this.form.get(mapped);
  }

  protected goToTab(index: number): void {
    this.activeTabIndex.set(index);
  }

  protected goBack(): void {
    this.activeTabIndex.update((index) => Math.max(0, index - 1));
  }

  protected goNext(): void {
    const index = this.activeTabIndex();
    let valid = true;

    for (const name of TAB_FIELD_NAMES[index]) {
      const control = this.form.get(name);
      control?.markAsTouched();
      if (control?.invalid) valid = false;
    }

    if (index === 1 && this.isWarehouseScoped() && !this.form.controls.warehouseId.value) {
      valid = false;
    }

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < this.tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  private formIsInvalid(): boolean {
    return this.form.invalid || (this.isWarehouseScoped() && !this.form.controls.warehouseId.value);
  }

  private firstInvalidTabIndex(): number {
    if (this.isWarehouseScoped() && !this.form.controls.warehouseId.value) return 1;
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      if (TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid)) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    const mapped = StorageLocationSetupPage.SERVER_FIELD_MAP[field] ?? field;
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(mapped));
    return index === -1 ? 0 : index;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  private markEverythingTouched(): void {
    this.form.markAllAsTouched();
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.confirmationOpen.set(true);
  }

  protected closeConfirmation(): void {
    this.confirmationOpen.set(false);
  }

  protected async confirmAndSubmit(): Promise<void> {
    await this.onSubmit();
  }

  protected confirmationSummary() {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? optionValue;

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branch: findLabel(this.branchOptions(), value.branchId),
      storageStructure: value.belongsTo === 'warehouse' ? findLabel(this.warehouseOptions(), value.warehouseId) : 'Branch (direct)',
      storageLocationName: value.storageLocationName,
      storageLocationCode: value.storageLocationCode,
      storageLocationType: findLabel(this.storageLocationTypeOptions(), value.storageLocationTypeId),
      status: this.isEditMode() ? findLabel(this.statusOptions, value.storageLocationStatus) : null,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const storageLocationId = this.editStorageLocationId();
      const saved =
        this.isEditMode() && storageLocationId
          ? await this.storageLocationService.updateStorageLocation(storageLocationId, request)
          : await this.storageLocationService.createStorageLocation(request);

      this.savedStorageLocationName.set(saved.storageLocationName);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      let firstErrorField: string | null = null;
      for (const fieldError of details.fieldErrors) {
        const control = this.resolveControl(fieldError.field);
        if (control) {
          control.setErrors({ server: fieldError.message });
          control.markAsTouched();
          firstErrorField ??= fieldError.field;
        }
      }

      if (firstErrorField) {
        this.activeTabIndex.set(this.tabIndexForServerField(firstErrorField));
        this.focusFirstInvalidField();
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async goToDashboardAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard']);
  }

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations']);
  }
}
