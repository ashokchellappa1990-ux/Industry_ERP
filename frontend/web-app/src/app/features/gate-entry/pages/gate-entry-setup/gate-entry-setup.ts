import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { GateEntryService } from '../../../../core/services/gate-entry.service';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { TransportCompanyService } from '../../../../core/services/transport-company.service';
import { VehicleService } from '../../../../core/services/vehicle.service';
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
import type { CustomerListItem } from '../../../../shared/models/customer.model';
import type {
  CreateGateEntryRequest,
  GateEntryDispatchType,
  GateEntryEditDetail,
  GateEntryType,
} from '../../../../shared/models/gate-entry.model';
import type { ItemCategory } from '../../../../shared/models/item.model';
import type { SupplierListItem } from '../../../../shared/models/supplier.model';
import type { CreateTransportCompanyRequest, TransportCompanyListItem } from '../../../../shared/models/transport-company.model';
import type { CreateVehicleRequest, VehicleListItem, VehicleOwnerType } from '../../../../shared/models/vehicle.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const DECIMAL_CHAR_PATTERN = /[0-9.]/;

const ENTRY_TYPE_LABELS: Record<GateEntryType, string> = {
  DISPATCH: 'Dispatch',
  RAW_MATERIAL: 'Raw Material',
};

const DISPATCH_TYPE_OPTIONS: SelectOption[] = [
  { value: 'CUSTOMER_DISPATCH', label: 'Customer Dispatch' },
  { value: 'STOCK_TRANSFER', label: 'Stock Transfer' },
  { value: 'PURCHASE_RETURN', label: 'Purchase Return' },
  { value: 'PRODUCTION_TRANSFER', label: 'Production Transfer' },
  { value: 'JOB_WORK', label: 'Job Work' },
  { value: 'OTHERS', label: 'Others' },
];

const OWNER_TYPE_OPTIONS: SelectOption[] = [
  { value: 'Customer', label: 'Customer' },
  { value: 'Own', label: 'Own' },
  { value: 'Hired', label: 'Hired' },
  { value: 'Transporter', label: 'Transporter' },
  { value: 'Supplier', label: 'Supplier' },
  { value: 'Contract', label: 'Contract' },
];

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

function toTransportCompanyOptions(companies: TransportCompanyListItem[]): SelectOption[] {
  return companies.map((company) => ({ value: company.id, label: `${company.transportCompanyCode} - ${company.transportCompanyName}` }));
}

function toVehicleOptions(vehicles: VehicleListItem[]): SelectOption[] {
  return vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.vehicleNo }));
}

function toCustomerOptions(customers: CustomerListItem[]): SelectOption[] {
  return customers.map((customer) => ({ value: customer.id, label: `${customer.customerCode} - ${customer.customerName}` }));
}

function toSupplierOptions(suppliers: SupplierListItem[]): SelectOption[] {
  return suppliers.map((supplier) => ({ value: supplier.id, label: `${supplier.supplierCode} - ${supplier.supplierName}` }));
}

// Mirrors Item Setup's own indented-tree rendering for this same organization-scoped category list.
function toItemCategoryOptions(categories: ItemCategory[]): SelectOption[] {
  const byParent = new Map<string | null, ItemCategory[]>();
  for (const category of categories) {
    const siblings = byParent.get(category.parentCategoryId) ?? [];
    siblings.push(category);
    byParent.set(category.parentCategoryId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => a.displayOrder - b.displayOrder || a.categoryName.localeCompare(b.categoryName));
  }

  const options: SelectOption[] = [];
  const visit = (parentId: string | null, depth: number) => {
    for (const category of byParent.get(parentId) ?? []) {
      const prefix = depth > 0 ? '— '.repeat(depth) : '';
      options.push({ value: category.id, label: `${prefix}${category.categoryName}` });
      visit(category.id, depth + 1);
    }
  };
  visit(null, 0);
  return options;
}

@Component({
  selector: 'app-gate-entry-setup-page',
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
  templateUrl: './gate-entry-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GateEntrySetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly vehicleService = inject(VehicleService);
  private readonly transportCompanyService = inject(TransportCompanyService);
  private readonly customerService = inject(CustomerService);
  private readonly supplierService = inject(SupplierService);
  private readonly itemService = inject(ItemService);
  private readonly gateEntryService = inject(GateEntryService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  // Not user-editable on this page - resolved once from the logged-in user's organization/branch
  // context (create mode) or from the record being edited (edit mode, never re-derived so an
  // existing record's branch is never silently changed), and shown read-only in the page header.
  protected readonly organizationId = signal('');
  protected readonly organizationLabel = signal('');
  protected readonly branchId = signal('');
  protected readonly branchLabel = signal('');

  // Decided before this page is reached (the list page's "New Gate Entry" chooser modal, or the
  // record being edited) - fixed context here, not a user-editable field.
  protected readonly entryType = signal<GateEntryType>('DISPATCH');

  protected readonly form = this.formBuilder.nonNullable.group({
    securityOfficer: ['', [Validators.maxLength(150)]],
    vehicleId: ['', [Validators.required]],
    vehicleTypeId: [''],
    transportCompanyId: [''],
    dispatchType: ['' as GateEntryDispatchType | ''],
    customerId: [''],
    deliveryAddress: ['', [Validators.maxLength(400)]],
    supplierId: [''],
    itemCategoryId: [''],
    driverName: ['', [Validators.maxLength(150)]],
    // These fields are not captured from this page today - left in the form (always empty/
    // defaulted) purely so an existing record's saved values round-trip unchanged on edit.
    transportMode: [''],
    trailerNumber: [''],
    containerNumber: [''],
    driverMobile: [''],
    driverLicenseNo: [''],
    helperName: [''],
    helperMobile: [''],
    vehicleCapacity: [''],
    expectedLoadWeight: [''],
    sealNumber: [''],
    gpsAvailable: [false],
    purpose: [''],
    expectedExitTime: [''],
    loadingBay: [''],
    remarks: [''],
    currencyMasterId: [''],
  });

  protected readonly vehicles = signal<VehicleListItem[]>([]);
  protected readonly vehicleTypes = signal<CommonMaster[]>([]);
  protected readonly transportCompanies = signal<TransportCompanyListItem[]>([]);
  protected readonly customers = signal<CustomerListItem[]>([]);
  protected readonly suppliers = signal<SupplierListItem[]>([]);
  protected readonly itemCategories = signal<ItemCategory[]>([]);

  protected readonly vehicleOptions = computed<SelectOption[]>(() => toVehicleOptions(this.vehicles()));
  protected readonly vehicleTypeOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.vehicleTypes()));
  protected readonly transportCompanyOptions = computed<SelectOption[]>(() => toTransportCompanyOptions(this.transportCompanies()));
  protected readonly customerOptions = computed<SelectOption[]>(() => toCustomerOptions(this.customers()));
  protected readonly supplierOptions = computed<SelectOption[]>(() => toSupplierOptions(this.suppliers()));
  protected readonly itemCategoryOptions = computed<SelectOption[]>(() => toItemCategoryOptions(this.itemCategories()));

  protected readonly dispatchTypeOptions = DISPATCH_TYPE_OPTIONS;

  protected readonly isRawMaterial = computed(() => this.entryType() === 'RAW_MATERIAL');
  protected readonly isCustomerDispatch = computed(() => this.form.controls.dispatchType.value === 'CUSTOMER_DISPATCH');
  protected readonly entryTypeLabel = computed(() => ENTRY_TYPE_LABELS[this.entryType()]);

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedGateEntryNo = signal<string | null>(null);
  protected readonly savedGateEntryId = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(true);
  protected readonly editGateEntryId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Gate Entry'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Gate Entry Updated' : 'Gate Entry Created';
    return this.isEditMode() ? 'Confirm Gate Entry Changes' : 'Confirm Gate Entry Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the gate entry is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  // --- Quick-add Vehicle (the "+" next to the Vehicle field) ---
  protected readonly vehicleQuickAddOpen = signal(false);
  protected readonly vehicleQuickAddSubmitting = signal(false);
  protected readonly vehicleQuickAddError = signal<string | null>(null);
  protected readonly ownerTypeOptions = OWNER_TYPE_OPTIONS;
  protected readonly vehicleQuickAddForm = this.formBuilder.nonNullable.group({
    vehicleNo: ['', [Validators.required, Validators.maxLength(20)]],
    ownerType: ['Customer' as VehicleOwnerType, [Validators.required]],
    vehicleTypeId: [''],
  });

  // --- Quick-add Transport Company (the "+" next to the Transport Company field) ---
  protected readonly transportCompanyQuickAddOpen = signal(false);
  protected readonly transportCompanyQuickAddSubmitting = signal(false);
  protected readonly transportCompanyQuickAddError = signal<string | null>(null);
  protected readonly countries = signal<Country[]>([]);
  protected readonly quickAddStates = signal<CommonMaster[]>([]);
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly stateOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.quickAddStates()));
  protected readonly transportCompanyQuickAddForm = this.formBuilder.nonNullable.group({
    transportCompanyCode: ['', [Validators.required, Validators.maxLength(40)]],
    transportCompanyName: ['', [Validators.required, Validators.maxLength(150)]],
    gstin: ['', [Validators.maxLength(20)]],
    addressLine1: ['', [Validators.required, Validators.maxLength(150)]],
    countryCode: ['IN', [Validators.required]],
    stateId: ['', [Validators.required]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    postalCode: ['', [Validators.maxLength(20)]],
  });

  constructor() {
    this.loadStaticMaster('VEHICLE_TYPE', this.vehicleTypes);

    this.form.controls.dispatchType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onDispatchTypeChange());
    this.form.controls.vehicleId.valueChanges.pipe(takeUntilDestroyed()).subscribe((vehicleId) => this.onVehicleChange(vehicleId));

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.countries.set(countries));
    this.transportCompanyQuickAddForm.controls.countryCode.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((countryCode) => this.onQuickAddCountryChange(countryCode));

    const routeGateEntryId = this.route.snapshot.paramMap.get('gateEntryId');
    if (routeGateEntryId) {
      this.isEditMode.set(true);
      this.editGateEntryId.set(routeGateEntryId);
      void this.initializeEditMode(routeGateEntryId);
    } else {
      const queryEntryType = this.route.snapshot.queryParamMap.get('entryType');
      this.entryType.set(queryEntryType === 'RAW_MATERIAL' ? 'RAW_MATERIAL' : 'DISPATCH');
      void this.initializeCreateMode();
    }
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => target.set(masters));
  }

  private onQuickAddCountryChange(countryCode: string): void {
    this.transportCompanyQuickAddForm.controls.stateId.setValue('', { emitEvent: false });
    this.quickAddStates.set([]);
    if (!countryCode) return;
    this.platformService
      .getMasters('STATE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((states) => this.quickAddStates.set(states));
  }

  private onVehicleChange(vehicleId: string): void {
    // Auto-fills Vehicle Type / Transport Company from the selected vehicle's own master record -
    // still user-editable afterwards if this particular gate entry needs something different.
    const vehicle = this.vehicles().find((candidate) => candidate.id === vehicleId);
    if (!vehicle) return;
    if (vehicle.vehicleTypeId) this.form.controls.vehicleTypeId.setValue(vehicle.vehicleTypeId, { emitEvent: false });
    if (vehicle.transportCompanyId) this.form.controls.transportCompanyId.setValue(vehicle.transportCompanyId, { emitEvent: false });
  }

  private async initializeCreateMode(): Promise<void> {
    try {
      const organization = await firstValueFrom(this.organizationService.getCurrentOrganization());
      if (!organization) {
        this.serverError.set('No organization was found for your account. Please complete Organization Setup first.');
        return;
      }

      this.organizationId.set(organization.id);
      this.organizationLabel.set(`${organization.organizationName} (${organization.organizationCode})`);

      // No "primary branch for a user" concept exists yet - the first branch returned is used as
      // a deliberate, flagged simplification.
      const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organization.id));
      const defaultBranch = branches[0];
      if (!defaultBranch) {
        this.serverError.set('No branch was found for your organization. Please set up a branch first.');
        return;
      }

      this.branchId.set(defaultBranch.id);
      this.branchLabel.set(`${defaultBranch.branchCode} - ${defaultBranch.branchName}`);

      await this.loadDependentOptions(organization.id);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async initializeEditMode(gateEntryId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.gateEntryService.getGateEntryForEdit(gateEntryId));
      if (!detail) {
        this.serverError.set('No gate entry was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: GateEntryEditDetail): Promise<void> {
    this.entryType.set(detail.entryType);
    this.organizationId.set(detail.organizationId);
    this.branchId.set(detail.branchId);

    this.form.patchValue(
      {
        securityOfficer: detail.securityOfficer ?? '',
        vehicleId: detail.vehicleId,
        vehicleTypeId: detail.vehicleTypeId ?? '',
        transportCompanyId: detail.transportCompanyId ?? '',
        transportMode: detail.transportMode ?? '',
        trailerNumber: detail.trailerNumber ?? '',
        containerNumber: detail.containerNumber ?? '',
        dispatchType: detail.dispatchType ?? '',
        customerId: detail.customerId ?? '',
        deliveryAddress: detail.deliveryAddress ?? '',
        supplierId: detail.supplierId ?? '',
        itemCategoryId: detail.itemCategoryId ?? '',
        driverName: detail.driverName ?? '',
        driverMobile: detail.driverMobile ?? '',
        driverLicenseNo: detail.driverLicenseNo ?? '',
        helperName: detail.helperName ?? '',
        helperMobile: detail.helperMobile ?? '',
        vehicleCapacity: detail.vehicleCapacity !== null ? String(detail.vehicleCapacity) : '',
        expectedLoadWeight: detail.expectedLoadWeight !== null ? String(detail.expectedLoadWeight) : '',
        sealNumber: detail.sealNumber ?? '',
        gpsAvailable: detail.gpsAvailable,
        purpose: detail.purpose ?? '',
        expectedExitTime: toDatetimeLocalValue(detail.expectedExitTime),
        loadingBay: detail.loadingBay ?? '',
        remarks: detail.remarks ?? '',
        currencyMasterId: detail.currencyMasterId ?? '',
      },
      { emitEvent: false },
    );

    const organization = await firstValueFrom(this.organizationService.getCurrentOrganization());
    this.organizationLabel.set(organization ? `${organization.organizationName} (${organization.organizationCode})` : detail.organizationId);

    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(detail.organizationId));
    const branch = branches.find((candidate) => candidate.id === detail.branchId);
    this.branchLabel.set(branch ? `${branch.branchCode} - ${branch.branchName}` : detail.branchId);

    await this.loadDependentOptions(detail.organizationId);
  }

  private async loadDependentOptions(organizationId: string): Promise<void> {
    const vehicles = await firstValueFrom(
      this.vehicleService.listVehicles({ filters: { organizationId, vehicleStatus: 'active' }, sortColumn: 'vehicleNo', sortDirection: 'asc', page: 1, pageSize: 100 }),
    );
    this.vehicles.set(vehicles.items);

    const transportCompanies = await firstValueFrom(this.transportCompanyService.listOptions(organizationId));
    this.transportCompanies.set(transportCompanies);

    const customers = await firstValueFrom(
      this.customerService.listCustomers({ filters: { organizationId, customerStatus: 'active' }, sortColumn: 'customerName', sortDirection: 'asc', page: 1, pageSize: 100 }),
    );
    this.customers.set(customers.items);

    const suppliers = await firstValueFrom(
      this.supplierService.listSuppliers({
        filters: { organizationId, supplierStatus: 'active', excludeTransportLinked: true },
        sortColumn: 'supplierName',
        sortDirection: 'asc',
        page: 1,
        pageSize: 100,
      }),
    );
    this.suppliers.set(suppliers.items);

    const itemCategories = await firstValueFrom(this.itemService.listItemCategories(organizationId));
    this.itemCategories.set(itemCategories);
  }

  private onDispatchTypeChange(): void {
    if (!this.isCustomerDispatch()) {
      this.form.controls.customerId.setValue('', { emitEvent: false });
    }
  }

  protected vehicleIdError(): string | null {
    return this.fieldError(this.form.controls.vehicleId, { required: 'Please select a vehicle' });
  }

  protected customerIdError(): string | null {
    const control = this.form.controls.customerId;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (this.isCustomerDispatch() && !control.value) return 'Customer is required for a customer dispatch';
    return null;
  }

  protected supplierIdError(): string | null {
    const control = this.form.controls.supplierId;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (this.isRawMaterial() && !control.value) return 'Supplier is required for a raw material gate entry';
    return null;
  }

  protected async goToGateEntryList(): Promise<void> {
    await this.router.navigate(['/dashboard/gate-entries']);
  }

  // --- Quick-add Vehicle ---

  protected openVehicleQuickAdd(): void {
    this.vehicleQuickAddError.set(null);
    this.vehicleQuickAddForm.reset({ vehicleNo: '', ownerType: 'Customer', vehicleTypeId: '' });
    this.vehicleQuickAddOpen.set(true);
  }

  protected closeVehicleQuickAdd(): void {
    this.vehicleQuickAddOpen.set(false);
  }

  protected async submitVehicleQuickAdd(): Promise<void> {
    if (this.vehicleQuickAddForm.invalid) {
      this.vehicleQuickAddForm.markAllAsTouched();
      return;
    }

    this.vehicleQuickAddSubmitting.set(true);
    this.vehicleQuickAddError.set(null);

    try {
      const value = this.vehicleQuickAddForm.getRawValue();
      const request: CreateVehicleRequest = {
        organizationId: this.organizationId(),
        ownerType: value.ownerType,
        vehicleNo: value.vehicleNo,
        vehicleTypeId: value.vehicleTypeId || undefined,
      };
      const created = await this.vehicleService.createVehicle(request);
      this.vehicles.update((current) => [...current, created]);
      this.form.controls.vehicleId.setValue(created.id);
      this.vehicleQuickAddOpen.set(false);
    } catch (error) {
      this.vehicleQuickAddError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.vehicleQuickAddSubmitting.set(false);
    }
  }

  // --- Quick-add Transport Company ---

  protected openTransportCompanyQuickAdd(): void {
    this.transportCompanyQuickAddError.set(null);
    this.transportCompanyQuickAddForm.reset({
      transportCompanyCode: '',
      transportCompanyName: '',
      gstin: '',
      addressLine1: '',
      countryCode: 'IN',
      stateId: '',
      city: '',
      postalCode: '',
    });
    this.transportCompanyQuickAddOpen.set(true);
  }

  protected closeTransportCompanyQuickAdd(): void {
    this.transportCompanyQuickAddOpen.set(false);
  }

  protected async submitTransportCompanyQuickAdd(): Promise<void> {
    if (this.transportCompanyQuickAddForm.invalid) {
      this.transportCompanyQuickAddForm.markAllAsTouched();
      return;
    }

    this.transportCompanyQuickAddSubmitting.set(true);
    this.transportCompanyQuickAddError.set(null);

    try {
      const value = this.transportCompanyQuickAddForm.getRawValue();
      const request: CreateTransportCompanyRequest = {
        organizationId: this.organizationId(),
        transportCompanyCode: value.transportCompanyCode,
        transportCompanyName: value.transportCompanyName,
        gstin: value.gstin || undefined,
        addresses: [
          {
            addressLine1: value.addressLine1,
            countryCode: value.countryCode,
            stateId: value.stateId,
            city: value.city,
            postalCode: value.postalCode || undefined,
          },
        ],
        contacts: [],
      };
      const created = await this.transportCompanyService.createTransportCompany(request);
      this.transportCompanies.update((current) => [...current, created]);
      this.form.controls.transportCompanyId.setValue(created.id);
      this.transportCompanyQuickAddOpen.set(false);
    } catch (error) {
      this.transportCompanyQuickAddError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.transportCompanyQuickAddSubmitting.set(false);
    }
  }

  // --- Live "what you're entering" summary panel, shown beside the form in place of a step rail ---

  // Deliberately mandatory-fields-only - this panel is a quick at-a-glance reference, not a replay
  // of the whole form, so the optional fields (vehicle type, transport company, item category,
  // driver name, etc.) are left out.
  protected summaryItems(): { label: string; value: string; highlight?: boolean }[] {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? null;

    const items: { label: string; value: string; highlight?: boolean }[] = [
      { label: 'Entry Type', value: this.entryTypeLabel() },
      { label: 'Organization', value: this.organizationLabel() || '—', highlight: true },
      { label: 'Branch', value: this.branchLabel() || '—', highlight: true },
      { label: 'Vehicle', value: findLabel(this.vehicleOptions(), value.vehicleId) ?? '—' },
    ];

    if (this.isRawMaterial()) {
      const supplierLabel = value.supplierId ? findLabel(this.supplierOptions(), value.supplierId) : null;
      items.push({ label: 'Supplier', value: supplierLabel ?? '—' });
    } else if (this.isCustomerDispatch()) {
      const customerLabel = value.customerId ? findLabel(this.customerOptions(), value.customerId) : null;
      items.push({ label: 'Customer', value: customerLabel ?? '—' });
    }

    return items;
  }

  private buildRequest(): CreateGateEntryRequest {
    const value = this.form.getRawValue();
    const isDispatch = this.entryType() === 'DISPATCH';

    return {
      organizationId: this.organizationId(),
      branchId: this.branchId(),
      entryType: this.entryType(),
      securityOfficer: value.securityOfficer || undefined,
      vehicleId: value.vehicleId,
      vehicleTypeId: value.vehicleTypeId || undefined,
      transportCompanyId: value.transportCompanyId || undefined,
      transportMode: (value.transportMode as CreateGateEntryRequest['transportMode']) || undefined,
      trailerNumber: value.trailerNumber || undefined,
      containerNumber: value.containerNumber || undefined,
      dispatchType: isDispatch ? value.dispatchType || undefined : undefined,
      customerId: isDispatch && value.customerId ? value.customerId : undefined,
      deliveryAddress: isDispatch ? value.deliveryAddress || undefined : undefined,
      supplierId: !isDispatch ? value.supplierId || undefined : undefined,
      itemCategoryId: value.itemCategoryId || undefined,
      driverName: value.driverName || undefined,
      driverMobile: value.driverMobile || undefined,
      driverLicenseNo: value.driverLicenseNo || undefined,
      helperName: value.helperName || undefined,
      helperMobile: value.helperMobile || undefined,
      vehicleCapacity: value.vehicleCapacity ? Number(value.vehicleCapacity) : undefined,
      expectedLoadWeight: value.expectedLoadWeight ? Number(value.expectedLoadWeight) : undefined,
      sealNumber: value.sealNumber || undefined,
      gpsAvailable: value.gpsAvailable,
      purpose: value.purpose || undefined,
      expectedExitTime: value.expectedExitTime ? new Date(value.expectedExitTime).toISOString() : undefined,
      loadingBay: value.loadingBay || undefined,
      remarks: value.remarks || undefined,
      currencyMasterId: value.currencyMasterId || undefined,
      items: [],
    };
  }

  private formIsInvalid(): boolean {
    if (this.form.invalid) return true;
    if (this.isCustomerDispatch() && !this.form.controls.customerId.value) return true;
    if (this.isRawMaterial() && !this.form.controls.supplierId.value) return true;
    return false;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.form.markAllAsTouched();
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
      organization: this.organizationLabel(),
      branch: this.branchLabel(),
      entryType: this.entryTypeLabel(),
      vehicleNo: findLabel(this.vehicleOptions(), value.vehicleId),
      party: this.isRawMaterial() ? findLabel(this.supplierOptions(), value.supplierId) : value.customerId ? findLabel(this.customerOptions(), value.customerId) : '—',
      itemCategory: value.itemCategoryId ? findLabel(this.itemCategoryOptions(), value.itemCategoryId) : '—',
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.form.markAllAsTouched();
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const gateEntryId = this.editGateEntryId();
      const saved = this.isEditMode() && gateEntryId
        ? await this.gateEntryService.updateGateEntry(gateEntryId, request)
        : await this.gateEntryService.createGateEntry(request);

      this.savedGateEntryNo.set(saved.gateEntryNo);
      this.savedGateEntryId.set(saved.id);
      this.savedSuccessfully.set(true);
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
      this.focusFirstInvalidField();
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async goToDashboardAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard']);
  }

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/gate-entries']);
  }

  protected async goToViewAfterSave(): Promise<void> {
    const gateEntryId = this.savedGateEntryId();
    if (gateEntryId) await this.router.navigate(['/dashboard/gate-entries', gateEntryId, 'view']);
  }
}

// `datetime-local` inputs need "YYYY-MM-DDTHH:mm" with no timezone offset - converts from the
// server's ISO-with-offset string into the browser's local wall-clock time for display.
function toDatetimeLocalValue(isoValue: string | null): string {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
