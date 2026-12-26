import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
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
import type { Country } from '../../../../shared/models/country.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type {
  CreateWarehouseAddressRequest,
  CreateWarehouseContactRequest,
  UpdateWarehouseRequest,
  WarehouseEditDetail,
} from '../../../../shared/models/warehouse.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import type { FieldErrorMessages } from '../../../../shared/utilities/form-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const WAREHOUSE_NAME_PATTERN = /^[A-Za-z0-9 .&'/-]+$/;
const WAREHOUSE_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9 -]+$/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const PHONE_PATTERN = /^\+?[1-9]\d{7,14}$/;

const WAREHOUSE_NAME_CHAR_PATTERN = /[A-Za-z0-9 .&'/-]/;
const WAREHOUSE_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const POSTAL_CODE_CHAR_PATTERN = /[A-Za-z0-9 -]/;
const PERSON_NAME_CHAR_PATTERN = /[A-Za-z .'-]/;
const PHONE_CHAR_PATTERN = /[0-9+]/;
const CAPACITY_CHAR_PATTERN = /[0-9.]/;

export interface WarehouseSetupTab {
  label: string;
}

const TABS: WarehouseSetupTab[] = [
  { label: 'Organization & Branch' },
  { label: 'Basic Information' },
  { label: 'Address & Location' },
  { label: 'Contact Information' },
  { label: 'Configuration' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab instead
// of the whole form. Address (index 2) and Contact (index 3) are validated separately, via their
// own FormArrays - only the shared "countryCode" field on the Address tab is a flat control.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'branchId'],
  ['warehouseCode', 'warehouseName', 'warehouseTypeId', 'warehouseDescription'],
  ['countryCode'],
  [],
  ['isDefault', 'storageLocationTrackingEnabled', 'allowMultipleProducts', 'allowNegativeStock', 'capacity', 'capacityUomId', 'remarks', 'warehouseStatus'],
];

// A fixed system status (a DB check constraint on warehouses.warehouse_status), not a
// common_masters list - the same two options the warehouse list page's own status filter uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

function toSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

@Component({
  selector: 'app-warehouse-setup-page',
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
  templateUrl: './warehouse-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WarehouseSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly warehouseService = inject(WarehouseService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly warehouseNameCharPattern = WAREHOUSE_NAME_CHAR_PATTERN;
  protected readonly warehouseCodeCharPattern = WAREHOUSE_CODE_CHAR_PATTERN;
  protected readonly postalCodeCharPattern = POSTAL_CODE_CHAR_PATTERN;
  protected readonly personNameCharPattern = PERSON_NAME_CHAR_PATTERN;
  protected readonly phoneCharPattern = PHONE_CHAR_PATTERN;
  protected readonly capacityCharPattern = CAPACITY_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    branchId: ['', [Validators.required]],
    warehouseCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(WAREHOUSE_CODE_PATTERN)]],
    warehouseName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(WAREHOUSE_NAME_PATTERN)]],
    warehouseTypeId: ['', [Validators.required]],
    warehouseDescription: ['', [Validators.maxLength(500)]],
    // A single country shared by every address entered for this warehouse - kept as one top-level
    // field (rather than per-row) so the State choices only need to be loaded once, the same
    // simplification Organization/Supplier Setup already use for their addresses.
    countryCode: ['', [Validators.required]],
    isDefault: [false],
    storageLocationTrackingEnabled: [false],
    allowMultipleProducts: [true],
    allowNegativeStock: [false],
    capacity: ['', [Validators.min(0)]],
    capacityUomId: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new warehouse is always active).
    warehouseStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly addresses = this.formBuilder.array<ReturnType<typeof this.buildAddressGroup>>([]);
  protected readonly contacts = this.formBuilder.array<ReturnType<typeof this.buildContactGroup>>([]);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly warehouseTypes = signal<CommonMaster[]>([]);
  protected readonly capacityUoms = signal<CommonMaster[]>([]);
  protected readonly countries = signal<Country[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly warehouseTypeOptions = computed(() => toSelectOptions(this.warehouseTypes()));
  protected readonly capacityUomOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.capacityUoms())]);
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly stateOptions = computed(() => toSelectOptions(this.states()));
  protected readonly statusOptions = STATUS_OPTIONS;

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected selectedBranchCode(): string | null {
    const id = this.form.controls.branchId.value;
    return this.branches().find((branch) => branch.id === id)?.branchCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedWarehouseName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editWarehouseId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Warehouse'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Warehouse Updated' : 'Warehouse Created';
    return this.isEditMode() ? 'Confirm Warehouse Changes' : 'Confirm Warehouse Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode()
      ? 'Please review the details below before the changes are saved.'
      : 'Please review the details below before the warehouse is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  private editModeReady?: Promise<void>;

  constructor() {
    this.addresses.push(this.buildAddressGroup());

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.countries.set(countries));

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

    this.loadStaticMaster('WAREHOUSE_TYPE', this.warehouseTypes);
    this.loadStaticMaster('CAPACITY_UOM', this.capacityUoms);

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((countryCode) => this.onCountryChange(countryCode));

    const routeWarehouseId = this.route.snapshot.paramMap.get('warehouseId');
    if (routeWarehouseId) {
      this.isEditMode.set(true);
      this.editWarehouseId.set(routeWarehouseId);
      this.loadingEditDetail.set(true);
      // Kept so tests can await prefill completing deterministically instead of racing microtasks.
      this.editModeReady = this.initializeEditMode(routeWarehouseId);
    }
  }

  private async initializeEditMode(warehouseId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.warehouseService.getWarehouseForEdit(warehouseId));
      if (!detail) {
        this.serverError.set('No warehouse was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: WarehouseEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        warehouseCode: detail.warehouseCode,
        warehouseName: detail.warehouseName,
        warehouseTypeId: detail.warehouseTypeId,
        warehouseDescription: detail.warehouseDescription ?? '',
        isDefault: detail.isDefault,
        storageLocationTrackingEnabled: detail.storageLocationTrackingEnabled,
        allowMultipleProducts: detail.allowMultipleProducts,
        allowNegativeStock: detail.allowNegativeStock,
        capacity: detail.capacity !== undefined ? String(detail.capacity) : '',
        remarks: detail.remarks ?? '',
        warehouseStatus: detail.warehouseStatus,
      },
      { emitEvent: false },
    );

    await this.loadBranchOptions(detail.organizationId);
    this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });
    this.form.controls.capacityUomId.setValue(detail.capacityUomId ?? '', { emitEvent: false });

    // Every address this form saves carries the same country - derived here from the first saved
    // address, since that's how this UI always stores them.
    const countryCode = detail.addresses[0]?.countryCode ?? '';

    // Triggers onCountryChange via the valueChanges subscription (default emitEvent), which is
    // what actually loads the state master for this country.
    this.form.controls.countryCode.setValue(countryCode);

    this.addresses.clear();
    for (const address of detail.addresses) {
      const group = this.buildAddressGroup();
      group.patchValue({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? '',
        district: address.district ?? '',
        city: address.city,
        postalCode: address.postalCode ?? '',
      });
      group.controls.stateId.setValue(address.stateId, { emitEvent: false });
      this.addresses.push(group);
    }

    this.contacts.clear();
    for (const contact of detail.contacts) {
      const group = this.buildContactGroup();
      group.patchValue({
        contactPerson: contact.contactPerson,
        mobileNumber: contact.mobileNumber ?? '',
        email: contact.email ?? '',
        landlineNumber: contact.landlineNumber ?? '',
      });
      this.contacts.push(group);
    }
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

  private onOrganizationChange(organizationId: string): void {
    const previousBranch = this.form.controls.branchId.value;
    if (previousBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    void this.loadBranchOptions(organizationId);
  }

  private onCountryChange(countryCode: string): void {
    if (!countryCode) {
      this.states.set([]);
      return;
    }

    for (const address of this.addresses.controls) {
      address.controls.stateId.setValue('');
    }

    this.platformService
      .getMasters('STATE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((states) => this.states.set(states));
  }

  private buildAddressGroup() {
    return this.formBuilder.nonNullable.group({
      addressLine1: ['', [Validators.required, Validators.maxLength(150)]],
      addressLine2: ['', [Validators.maxLength(150)]],
      stateId: ['', [Validators.required]],
      district: ['', [Validators.maxLength(100)]],
      city: ['', [Validators.required, Validators.maxLength(100)]],
      postalCode: ['', [Validators.maxLength(20), Validators.pattern(POSTAL_CODE_PATTERN)]],
    });
  }

  private buildContactGroup() {
    return this.formBuilder.nonNullable.group({
      contactPerson: ['', [Validators.required, Validators.maxLength(150), Validators.pattern(PERSON_NAME_PATTERN)]],
      mobileNumber: ['', [Validators.pattern(PHONE_PATTERN)]],
      email: ['', [Validators.email, Validators.maxLength(254)]],
      landlineNumber: ['', [Validators.maxLength(20)]],
    });
  }

  protected addAddress(): void {
    this.addresses.push(this.buildAddressGroup());
  }

  protected removeAddress(index: number): void {
    if (this.addresses.length > 1) {
      this.addresses.removeAt(index);
    }
  }

  protected addContact(): void {
    this.contacts.push(this.buildContactGroup());
  }

  protected removeContact(index: number): void {
    this.contacts.removeAt(index);
  }

  protected addressError(index: number, field: string, messages: FieldErrorMessages): string | null {
    return this.fieldError(this.addresses.at(index).get(field), messages);
  }

  protected contactError(index: number, field: string, messages: FieldErrorMessages): string | null {
    return this.fieldError(this.contacts.at(index).get(field), messages);
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected branchIdError(): string | null {
    return this.fieldError(this.form.controls.branchId, { required: 'Please select a branch' });
  }

  protected warehouseCodeError(): string | null {
    return this.fieldError(this.form.controls.warehouseCode, {
      required: 'Warehouse code is required',
      minlength: 'Warehouse code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected warehouseNameError(): string | null {
    return this.fieldError(this.form.controls.warehouseName, {
      required: 'Warehouse name is required',
      minlength: 'Warehouse name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and & . - ' / are allowed",
    });
  }

  protected warehouseTypeIdError(): string | null {
    return this.fieldError(this.form.controls.warehouseTypeId, { required: 'Please select a warehouse type' });
  }

  protected countryCodeError(): string | null {
    return this.fieldError(this.form.controls.countryCode, { required: 'Please select a country' });
  }

  protected capacityError(): string | null {
    const control = this.form.controls.capacity;
    if (!control || !(control.touched || control.dirty) || !control.invalid) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    return 'Capacity cannot be negative';
  }

  protected async goToWarehouseList(): Promise<void> {
    await this.router.navigate(['/dashboard/warehouses']);
  }

  private buildRequest(): UpdateWarehouseRequest {
    const value = this.form.getRawValue();

    const addresses: CreateWarehouseAddressRequest[] = this.addresses.controls.map((group) => {
      const addressValue = group.getRawValue();
      return {
        addressLine1: addressValue.addressLine1,
        addressLine2: addressValue.addressLine2 || undefined,
        countryCode: value.countryCode,
        stateId: addressValue.stateId,
        district: addressValue.district || undefined,
        city: addressValue.city,
        postalCode: addressValue.postalCode || undefined,
      };
    });

    const contacts: CreateWarehouseContactRequest[] = this.contacts.controls.map((group) => {
      const contactValue = group.getRawValue();
      return {
        contactPerson: contactValue.contactPerson,
        mobileNumber: contactValue.mobileNumber || undefined,
        email: contactValue.email || undefined,
        landlineNumber: contactValue.landlineNumber || undefined,
      };
    });

    return {
      organizationId: value.organizationId,
      branchId: value.branchId,
      warehouseCode: value.warehouseCode,
      warehouseName: value.warehouseName,
      warehouseTypeId: value.warehouseTypeId,
      warehouseDescription: value.warehouseDescription || undefined,
      addresses,
      contacts,
      isDefault: value.isDefault,
      storageLocationTrackingEnabled: value.storageLocationTrackingEnabled,
      allowMultipleProducts: value.allowMultipleProducts,
      allowNegativeStock: value.allowNegativeStock,
      capacity: value.capacity ? Number(value.capacity) : undefined,
      capacityUomId: value.capacityUomId || undefined,
      remarks: value.remarks || undefined,
      warehouseStatus: this.isEditMode() ? value.warehouseStatus : undefined,
    };
  }

  // Maps the backend's nested request-shape field names within each repeated address/contact
  // (e.g. "addresses.0.stateId") back to this row's FormGroup control names.
  private static readonly ADDRESS_FIELD_MAP: Record<string, string> = {
    addressLine1: 'addressLine1',
    addressLine2: 'addressLine2',
    stateId: 'stateId',
    district: 'district',
    city: 'city',
    postalCode: 'postalCode',
  };

  private static readonly CONTACT_FIELD_MAP: Record<string, string> = {
    contactPerson: 'contactPerson',
    mobileNumber: 'mobileNumber',
    email: 'email',
    landlineNumber: 'landlineNumber',
  };

  private resolveControl(field: string) {
    if (field.startsWith('addresses.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      if (name === 'countryCode') return this.form.controls.countryCode;
      const mapped = WarehouseSetupPage.ADDRESS_FIELD_MAP[name];
      return mapped && index < this.addresses.length ? this.addresses.at(index).get(mapped) : null;
    }

    if (field.startsWith('contacts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = WarehouseSetupPage.CONTACT_FIELD_MAP[name];
      return mapped && index < this.contacts.length ? this.contacts.at(index).get(mapped) : null;
    }

    return this.form.get(field);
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

    if (index === 2) {
      this.addresses.markAllAsTouched();
      if (this.addresses.invalid) valid = false;
    }

    if (index === 3) {
      this.contacts.markAllAsTouched();
      if (this.contacts.invalid) valid = false;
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
    return this.form.invalid || this.addresses.invalid || this.contacts.invalid;
  }

  private firstInvalidTabIndex(): number {
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      const flatInvalid = TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid);
      const arrayInvalid = (index === 2 && this.addresses.invalid) || (index === 3 && this.contacts.invalid);
      if (flatInvalid || arrayInvalid) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    if (field.startsWith('contacts.')) return 3;
    if (field.startsWith('addresses.')) return 2;
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(field));
    return index === -1 ? 0 : index;
  }

  // Jumping tabs re-renders the target tab's content, so the invalid field only exists in the DOM
  // after that render completes - a plain synchronous querySelector would run too early.
  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  private markEverythingTouched(): void {
    this.form.markAllAsTouched();
    this.addresses.markAllAsTouched();
    this.contacts.markAllAsTouched();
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
    const primaryAddress = this.addresses.at(0)?.getRawValue();

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branch: findLabel(this.branchOptions(), value.branchId),
      warehouseName: value.warehouseName,
      warehouseCode: value.warehouseCode,
      warehouseType: findLabel(this.warehouseTypeOptions(), value.warehouseTypeId),
      address: primaryAddress ? `${primaryAddress.addressLine1}, ${primaryAddress.city}` : '',
      country: findLabel(this.countryOptions(), value.countryCode),
      addressCount: this.addresses.length,
      contactCount: this.contacts.length,
      isDefault: value.isDefault,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.warehouseStatus) : null,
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
      const warehouseId = this.editWarehouseId();
      const saved =
        this.isEditMode() && warehouseId
          ? await this.warehouseService.updateWarehouse(warehouseId, request)
          : await this.warehouseService.createWarehouse(request);

      this.savedWarehouseName.set(saved.warehouseName);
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
    await this.router.navigate(['/dashboard/warehouses']);
  }
}
