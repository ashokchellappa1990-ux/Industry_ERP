import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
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
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { TransportCompanyListItem } from '../../../../shared/models/transport-company.model';
import type { UpdateVehicleRequest, VehicleEditDetail, VehicleOwnerType } from '../../../../shared/models/vehicle.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const VEHICLE_NO_CHAR_PATTERN = /[A-Z0-9 -]/;
const DECIMAL_CHAR_PATTERN = /[0-9.]/;
const INTEGER_CHAR_PATTERN = /[0-9]/;

export type VehicleSetupTabKey = 'scope' | 'basic' | 'capacity' | 'transporter' | 'tracking' | 'notes';

export interface VehicleSetupTab {
  key: VehicleSetupTabKey;
  label: string;
}

// "Capacity & Technical" and "Tracking & Compliance" are filtered out of the live `tabs` list
// (see the `tabs` computed below) whenever Owner Type isn't "Own" - the full vehicle profile
// doesn't apply to a customer/hired/transporter/supplier/contract vehicle, so there's nothing to
// show on those steps and they'd otherwise sit in the stepper empty.
const ALL_TABS: VehicleSetupTab[] = [
  { key: 'scope', label: 'Organization & Ownership' },
  { key: 'basic', label: 'Basic Information' },
  { key: 'capacity', label: 'Capacity & Technical' },
  { key: 'transporter', label: 'Transporter' },
  { key: 'tracking', label: 'Tracking & Compliance' },
  { key: 'notes', label: 'Notes' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab.
const TAB_FIELD_NAMES: Record<VehicleSetupTabKey, string[]> = {
  scope: ['organizationId', 'associatedWith', 'branchId', 'ownerType'],
  basic: ['vehicleNo', 'vehicleTypeId', 'vehicleCategory', 'make', 'model', 'manufacturingYear', 'registrationDate'],
  capacity: ['capacity', 'capacityUnit', 'numberOfAxles', 'bodyTypeId', 'fuelTypeId', 'engineNumber', 'chassisNumber', 'colour'],
  transporter: ['transportCompanyId', 'contractReference', 'effectiveFrom', 'effectiveTo'],
  tracking: [
    'rfidTagNo',
    'gpsDeviceId',
    'fastagId',
    'registrationNo',
    'registrationValidUpto',
    'insuranceNo',
    'insuranceValidUpto',
    'fitnessNo',
    'fitnessValidUpto',
    'pollutionNo',
    'pollutionValidUpto',
    'permitNo',
    'permitValidUpto',
  ],
  notes: ['remarks'],
};

const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ASSOCIATED_WITH_OPTIONS: SelectOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

// Fixed, non-extensible modes - a DB check constraint on vehicles.owner_type, not a
// common_masters list. Defaults to "Customer" per the feature spec: most vehicles entering via
// Gate Entry belong to the customer/supplier sending or receiving the load, not the business's
// own fleet.
const OWNER_TYPE_OPTIONS: (SelectOption & { hint: string })[] = [
  { value: 'Customer', label: 'Customer', hint: "The customer's own vehicle, arriving for a transaction." },
  { value: 'Own', label: 'Own', hint: "The business's own fleet vehicle - shows the full vehicle profile." },
  { value: 'Hired', label: 'Hired', hint: 'A vehicle hired for this transaction.' },
  { value: 'Transporter', label: 'Transporter', hint: "A transport company's own vehicle." },
  { value: 'Supplier', label: 'Supplier', hint: "The supplier's own vehicle, arriving for a transaction." },
  { value: 'Contract', label: 'Contract', hint: 'A vehicle under a standing contract.' },
];

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

function toTransportCompanyOptions(companies: TransportCompanyListItem[]): SelectOption[] {
  return companies.map((company) => ({ value: company.id, label: `${company.transportCompanyCode} - ${company.transportCompanyName}` }));
}

@Component({
  selector: 'app-vehicle-setup-page',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './vehicle-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VehicleSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly transportCompanyService = inject(TransportCompanyService);
  private readonly vehicleService = inject(VehicleService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly vehicleNoCharPattern = VEHICLE_NO_CHAR_PATTERN;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;
  protected readonly integerCharPattern = INTEGER_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    associatedWith: ['organization' as 'organization' | 'branch', [Validators.required]],
    branchId: [''],
    ownerType: ['Customer' as VehicleOwnerType, [Validators.required]],
    vehicleNo: ['', [Validators.required, Validators.maxLength(40)]],
    vehicleTypeId: [''],
    vehicleCategory: ['', [Validators.maxLength(100)]],
    make: ['', [Validators.maxLength(100)]],
    model: ['', [Validators.maxLength(100)]],
    manufacturingYear: [''],
    registrationDate: [''],
    capacity: ['0'],
    capacityUnit: ['', [Validators.maxLength(20)]],
    numberOfAxles: [''],
    bodyTypeId: [''],
    fuelTypeId: [''],
    engineNumber: ['', [Validators.maxLength(50)]],
    chassisNumber: ['', [Validators.maxLength(50)]],
    colour: ['', [Validators.maxLength(50)]],
    transportCompanyId: [''],
    contractReference: ['', [Validators.maxLength(100)]],
    effectiveFrom: [''],
    effectiveTo: [''],
    rfidTagNo: ['', [Validators.maxLength(50)]],
    gpsDeviceId: ['', [Validators.maxLength(50)]],
    fastagId: ['', [Validators.maxLength(50)]],
    registrationNo: ['', [Validators.maxLength(50)]],
    registrationValidUpto: [''],
    insuranceNo: ['', [Validators.maxLength(50)]],
    insuranceValidUpto: [''],
    fitnessNo: ['', [Validators.maxLength(50)]],
    fitnessValidUpto: [''],
    pollutionNo: ['', [Validators.maxLength(50)]],
    pollutionValidUpto: [''],
    permitNo: ['', [Validators.maxLength(50)]],
    permitValidUpto: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new vehicle is always active).
    vehicleStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly vehicleTypes = signal<CommonMaster[]>([]);
  protected readonly bodyTypes = signal<CommonMaster[]>([]);
  protected readonly fuelTypes = signal<CommonMaster[]>([]);
  protected readonly transportCompanies = signal<TransportCompanyListItem[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly vehicleTypeOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.vehicleTypes()));
  protected readonly bodyTypeOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.bodyTypes()));
  protected readonly fuelTypeOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.fuelTypes()));
  protected readonly transportCompanyOptions = computed<SelectOption[]>(() => toTransportCompanyOptions(this.transportCompanies()));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly associatedWithOptions = ASSOCIATED_WITH_OPTIONS;
  protected readonly ownerTypeOptions = OWNER_TYPE_OPTIONS;

  protected readonly isBranchScoped = signal(false);
  protected readonly isOwnVehicle = signal(false);

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedVehicleNo = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editVehicleId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Vehicle'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Vehicle Updated' : 'Vehicle Created';
    return this.isEditMode() ? 'Confirm Vehicle Changes' : 'Confirm Vehicle Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the vehicle is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = computed<VehicleSetupTab[]>(() =>
    this.isOwnVehicle() ? ALL_TABS : ALL_TABS.filter((tab) => tab.key !== 'capacity' && tab.key !== 'tracking'),
  );
  protected readonly activeTabIndex = signal(0);
  protected readonly activeTabKey = computed<VehicleSetupTabKey | undefined>(() => this.tabs()[this.activeTabIndex()]?.key);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs().length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs().length - 1)) * 100);

  // Inline "+Add Transport Company" affordance - lets the Transporter field be populated without
  // leaving the vehicle form, per the Transport Company Master feature spec's closing line. Every
  // transport company is also a supplier and needs at least one address, so this quick-create
  // captures the minimum required address fields alongside Code/Name.
  protected readonly addTransportCompanyOpen = signal(false);
  protected readonly addTransportCompanySubmitting = signal(false);
  protected readonly addTransportCompanyError = signal<string | null>(null);
  protected readonly newTransportCompanyCode = signal('');
  protected readonly newTransportCompanyName = signal('');
  protected readonly newTransportCompanyAddressLine1 = signal('');
  protected readonly newTransportCompanyCountryCode = signal('');
  protected readonly newTransportCompanyStateId = signal('');
  protected readonly newTransportCompanyCity = signal('');
  protected readonly newTransportCompanyCountries = signal<Country[]>([]);
  protected readonly newTransportCompanyStates = signal<CommonMaster[]>([]);
  protected readonly newTransportCompanyCountryOptions = computed<SelectOption[]>(() =>
    this.newTransportCompanyCountries().map((country) => ({ value: country.iso2, label: country.name })),
  );
  protected readonly newTransportCompanyStateOptions = computed<SelectOption[]>(() =>
    this.newTransportCompanyStates().map((master) => ({ value: master.id, label: master.masterName })),
  );

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // (rather than forcing an extra click on a dropdown with only one option) and leave
        // "Associated With" on its existing default of "Whole Organization". Skipped in edit mode
        // so this never races with applyEditDetail's own patchValue for the saved record.
        if (!this.isEditMode() && organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.loadStaticMaster('VEHICLE_TYPE', this.vehicleTypes);
    this.loadStaticMaster('BODY_TYPE', this.bodyTypes);
    this.loadStaticMaster('FUEL_TYPE', this.fuelTypes);

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.newTransportCompanyCountries.set(countries));

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.associatedWith.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onAssociatedWithChange());
    this.form.controls.ownerType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onOwnerTypeChange());

    const routeVehicleId = this.route.snapshot.paramMap.get('vehicleId');
    if (routeVehicleId) {
      this.isEditMode.set(true);
      this.editVehicleId.set(routeVehicleId);
      this.loadingEditDetail.set(true);
      void this.initializeEditMode(routeVehicleId);
    }
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => target.set(masters));
  }

  private async initializeEditMode(vehicleId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.vehicleService.getVehicleForEdit(vehicleId));
      if (!detail) {
        this.serverError.set('No vehicle was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: VehicleEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        associatedWith: detail.branchId ? 'branch' : 'organization',
        ownerType: detail.ownerType,
        vehicleNo: detail.vehicleNo,
        vehicleTypeId: detail.vehicleTypeId ?? '',
        vehicleCategory: detail.vehicleCategory ?? '',
        make: detail.make ?? '',
        model: detail.model ?? '',
        manufacturingYear: detail.manufacturingYear ? String(detail.manufacturingYear) : '',
        registrationDate: detail.registrationDate ?? '',
        capacity: detail.capacity !== undefined ? String(detail.capacity) : '0',
        capacityUnit: detail.capacityUnit ?? '',
        numberOfAxles: detail.numberOfAxles ? String(detail.numberOfAxles) : '',
        bodyTypeId: detail.bodyTypeId ?? '',
        fuelTypeId: detail.fuelTypeId ?? '',
        engineNumber: detail.engineNumber ?? '',
        chassisNumber: detail.chassisNumber ?? '',
        colour: detail.colour ?? '',
        transportCompanyId: detail.transportCompanyId ?? '',
        contractReference: detail.contractReference ?? '',
        effectiveFrom: detail.effectiveFrom ?? '',
        effectiveTo: detail.effectiveTo ?? '',
        rfidTagNo: detail.rfidTagNo ?? '',
        gpsDeviceId: detail.gpsDeviceId ?? '',
        fastagId: detail.fastagId ?? '',
        registrationNo: detail.registrationNo ?? '',
        registrationValidUpto: detail.registrationValidUpto ?? '',
        insuranceNo: detail.insuranceNo ?? '',
        insuranceValidUpto: detail.insuranceValidUpto ?? '',
        fitnessNo: detail.fitnessNo ?? '',
        fitnessValidUpto: detail.fitnessValidUpto ?? '',
        pollutionNo: detail.pollutionNo ?? '',
        pollutionValidUpto: detail.pollutionValidUpto ?? '',
        permitNo: detail.permitNo ?? '',
        permitValidUpto: detail.permitValidUpto ?? '',
        remarks: detail.remarks ?? '',
        vehicleStatus: detail.vehicleStatus,
      },
      { emitEvent: false },
    );

    this.isBranchScoped.set(!!detail.branchId);
    this.isOwnVehicle.set(detail.ownerType === 'Own');

    await this.loadBranchOptions(detail.organizationId);
    if (detail.branchId) {
      this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });
    }

    await this.loadTransportCompanyOptions(detail.organizationId);
  }

  private async loadBranchOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.branches.set([]);
      return;
    }
    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organizationId));
    this.branches.set(branches);
  }

  private async loadTransportCompanyOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.transportCompanies.set([]);
      return;
    }
    const companies = await firstValueFrom(this.transportCompanyService.listOptions(organizationId));
    this.transportCompanies.set(companies);
  }

  private onOrganizationChange(organizationId: string): void {
    const previousBranch = this.form.controls.branchId.value;
    if (previousBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    const previousTransportCompany = this.form.controls.transportCompanyId.value;
    if (previousTransportCompany) {
      this.form.controls.transportCompanyId.setValue('', { emitEvent: false });
    }
    void this.loadBranchOptions(organizationId);
    void this.loadTransportCompanyOptions(organizationId);
  }

  private onAssociatedWithChange(): void {
    const isBranch = this.form.controls.associatedWith.value === 'branch';
    this.isBranchScoped.set(isBranch);
    if (!isBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
  }

  private onOwnerTypeChange(): void {
    this.isOwnVehicle.set(this.form.controls.ownerType.value === 'Own');
    this.clampActiveTabIndex();
  }

  // Owner Type toggling off "Own" shrinks `tabs()` (the Capacity and Tracking & Compliance steps
  // disappear) - if the user was sitting on one of those steps (or past the new last step), move
  // back to the stepper's new last step instead of leaving activeTabIndex pointing past the end.
  private clampActiveTabIndex(): void {
    const maxIndex = this.tabs().length - 1;
    if (this.activeTabIndex() > maxIndex) {
      this.activeTabIndex.set(maxIndex);
    }
  }

  protected openAddTransportCompany(): void {
    this.addTransportCompanyError.set(null);
    this.newTransportCompanyCode.set('');
    this.newTransportCompanyName.set('');
    this.newTransportCompanyAddressLine1.set('');
    this.newTransportCompanyCountryCode.set('');
    this.newTransportCompanyStateId.set('');
    this.newTransportCompanyCity.set('');
    this.newTransportCompanyStates.set([]);
    this.addTransportCompanyOpen.set(true);
  }

  protected closeAddTransportCompany(): void {
    this.addTransportCompanyOpen.set(false);
  }

  protected onNewTransportCompanyCountryChange(countryCode: string): void {
    this.newTransportCompanyCountryCode.set(countryCode);
    this.newTransportCompanyStateId.set('');
    if (!countryCode) {
      this.newTransportCompanyStates.set([]);
      return;
    }
    this.platformService
      .getMasters('STATE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((states) => this.newTransportCompanyStates.set(states));
  }

  protected async submitAddTransportCompany(): Promise<void> {
    const organizationId = this.form.controls.organizationId.value;
    const code = this.newTransportCompanyCode().trim();
    const name = this.newTransportCompanyName().trim();
    const addressLine1 = this.newTransportCompanyAddressLine1().trim();
    const countryCode = this.newTransportCompanyCountryCode();
    const stateId = this.newTransportCompanyStateId();
    const city = this.newTransportCompanyCity().trim();

    if (!organizationId) {
      this.addTransportCompanyError.set('Please select an organization on this form first.');
      return;
    }
    if (!code || !name || !addressLine1 || !countryCode || !stateId || !city) {
      this.addTransportCompanyError.set('Code, Name and the address fields are all required.');
      return;
    }

    this.addTransportCompanySubmitting.set(true);
    this.addTransportCompanyError.set(null);

    try {
      const created = await this.transportCompanyService.createTransportCompany({
        organizationId,
        transportCompanyCode: code,
        transportCompanyName: name,
        addresses: [{ addressLine1, countryCode, stateId, city }],
        contacts: [],
      });
      await this.loadTransportCompanyOptions(organizationId);
      this.form.controls.transportCompanyId.setValue(created.id);
      this.addTransportCompanyOpen.set(false);
    } catch (error) {
      this.addTransportCompanyError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.addTransportCompanySubmitting.set(false);
    }
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected branchIdError(): string | null {
    const control = this.form.controls.branchId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.isBranchScoped() && !control.value) return 'Please select a branch';
    return null;
  }

  protected vehicleNoError(): string | null {
    return this.fieldError(this.form.controls.vehicleNo, { required: 'Vehicle No is required' });
  }

  protected manufacturingYearError(): string | null {
    const control = this.form.controls.manufacturingYear;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    const value = Number(control.value);
    if (control.value && (value < 1950 || value > 2100)) return 'Manufacturing Year must be between 1950 and 2100';
    return null;
  }

  protected async goToVehicleList(): Promise<void> {
    await this.router.navigate(['/dashboard/vehicles']);
  }

  private buildRequest(): UpdateVehicleRequest {
    const value = this.form.getRawValue();
    const isOwn = this.isOwnVehicle();

    return {
      organizationId: value.organizationId,
      branchId: value.associatedWith === 'branch' ? value.branchId || undefined : undefined,
      ownerType: value.ownerType,
      vehicleNo: value.vehicleNo,
      vehicleTypeId: value.vehicleTypeId || undefined,
      vehicleCategory: isOwn ? value.vehicleCategory || undefined : undefined,
      make: isOwn ? value.make || undefined : undefined,
      model: isOwn ? value.model || undefined : undefined,
      manufacturingYear: isOwn && value.manufacturingYear ? Number(value.manufacturingYear) : undefined,
      registrationDate: isOwn ? value.registrationDate || undefined : undefined,
      capacity: isOwn && value.capacity ? Number(value.capacity) : undefined,
      capacityUnit: isOwn ? value.capacityUnit || undefined : undefined,
      numberOfAxles: isOwn && value.numberOfAxles ? Number(value.numberOfAxles) : undefined,
      bodyTypeId: isOwn ? value.bodyTypeId || undefined : undefined,
      fuelTypeId: isOwn ? value.fuelTypeId || undefined : undefined,
      engineNumber: isOwn ? value.engineNumber || undefined : undefined,
      chassisNumber: isOwn ? value.chassisNumber || undefined : undefined,
      colour: isOwn ? value.colour || undefined : undefined,
      transportCompanyId: value.transportCompanyId || undefined,
      contractReference: isOwn ? value.contractReference || undefined : undefined,
      effectiveFrom: isOwn ? value.effectiveFrom || undefined : undefined,
      effectiveTo: isOwn ? value.effectiveTo || undefined : undefined,
      rfidTagNo: isOwn ? value.rfidTagNo || undefined : undefined,
      gpsDeviceId: isOwn ? value.gpsDeviceId || undefined : undefined,
      fastagId: isOwn ? value.fastagId || undefined : undefined,
      registrationNo: isOwn ? value.registrationNo || undefined : undefined,
      registrationValidUpto: isOwn ? value.registrationValidUpto || undefined : undefined,
      insuranceNo: isOwn ? value.insuranceNo || undefined : undefined,
      insuranceValidUpto: isOwn ? value.insuranceValidUpto || undefined : undefined,
      fitnessNo: isOwn ? value.fitnessNo || undefined : undefined,
      fitnessValidUpto: isOwn ? value.fitnessValidUpto || undefined : undefined,
      pollutionNo: isOwn ? value.pollutionNo || undefined : undefined,
      pollutionValidUpto: isOwn ? value.pollutionValidUpto || undefined : undefined,
      permitNo: isOwn ? value.permitNo || undefined : undefined,
      permitValidUpto: isOwn ? value.permitValidUpto || undefined : undefined,
      remarks: value.remarks || undefined,
      vehicleStatus: this.isEditMode() ? value.vehicleStatus : undefined,
    };
  }

  private formIsInvalid(): boolean {
    return this.form.invalid || (this.isBranchScoped() && !this.form.controls.branchId.value);
  }

  private firstInvalidTabIndex(): number {
    const tabs = this.tabs();
    if (this.isBranchScoped() && !this.form.controls.branchId.value) {
      const scopeIndex = tabs.findIndex((tab) => tab.key === 'scope');
      return scopeIndex === -1 ? 0 : scopeIndex;
    }
    for (let index = 0; index < tabs.length; index += 1) {
      const invalid = TAB_FIELD_NAMES[tabs[index].key].some((name) => this.form.get(name)?.invalid);
      if (invalid) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    const key = (Object.keys(TAB_FIELD_NAMES) as VehicleSetupTabKey[]).find((candidate) => TAB_FIELD_NAMES[candidate].includes(field));
    if (!key) return 0;
    const index = this.tabs().findIndex((tab) => tab.key === key);
    return index === -1 ? 0 : index;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  protected goToTab(index: number): void {
    this.activeTabIndex.set(index);
  }

  protected goBack(): void {
    this.activeTabIndex.update((index) => Math.max(0, index - 1));
  }

  protected goNext(): void {
    const tabs = this.tabs();
    const index = this.activeTabIndex();
    const key = tabs[index]?.key;
    let valid = true;

    if (key) {
      for (const name of TAB_FIELD_NAMES[key]) {
        const control = this.form.get(name);
        control?.markAsTouched();
        if (control?.invalid) valid = false;
      }
    }

    if (key === 'scope' && this.isBranchScoped() && !this.form.controls.branchId.value) {
      valid = false;
    }

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.form.markAllAsTouched();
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

  protected ownerTypeLabel(ownerType: VehicleOwnerType): string {
    return this.ownerTypeOptions.find((option) => option.value === ownerType)?.label ?? ownerType;
  }

  protected confirmationSummary() {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? optionValue;

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branch: value.associatedWith === 'branch' ? findLabel(this.branchOptions(), value.branchId) : 'Whole Organization',
      ownerType: this.ownerTypeLabel(value.ownerType),
      vehicleNo: value.vehicleNo,
      vehicleType: value.vehicleTypeId ? findLabel(this.vehicleTypeOptions(), value.vehicleTypeId) : '—',
      transportCompany: value.transportCompanyId ? findLabel(this.transportCompanyOptions(), value.transportCompanyId) : '—',
      capacity: this.isOwnVehicle() ? `${value.capacity || 0} ${value.capacityUnit || ''}`.trim() : null,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.vehicleStatus) : null,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.form.markAllAsTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const vehicleId = this.editVehicleId();
      const saved = this.isEditMode() && vehicleId ? await this.vehicleService.updateVehicle(vehicleId, request) : await this.vehicleService.createVehicle(request);

      this.savedVehicleNo.set(saved.vehicleNo);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      let firstErrorField: string | null = null;
      for (const fieldErr of details.fieldErrors) {
        const control = this.form.get(fieldErr.field);
        if (control) {
          control.setErrors({ server: fieldErr.message });
          control.markAsTouched();
          firstErrorField ??= fieldErr.field;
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
    await this.router.navigate(['/dashboard/vehicles']);
  }
}
