import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster, TaxTypeMetadata } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type {
  CreateAddressRequest,
  CreateBankAccountRequest,
  CreateContactRequest,
  CreateTaxRegistrationRequest,
  CustomerEditDetail,
  UpdateCustomerRequest,
} from '../../../../shared/models/customer.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import type { FieldErrorMessages } from '../../../../shared/utilities/form-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../../shared/utilities/indian-tax-id.util';

const MOBILE_LOCAL_PATTERN = /^\d{4,14}$/;
const CUSTOMER_NAME_PATTERN = /^[A-Za-z0-9 .&'/-]+$/;
const CUSTOMER_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9 -]+$/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const WEBSITE_PATTERN = /^https?:\/\/[^\s]+$/;
const ACCOUNT_NUMBER_PATTERN = /^[A-Za-z0-9]+$/;
const IFSC_PATTERN = /^[A-Z0-9]{11}$/;
const SWIFT_PATTERN = /^[A-Z0-9]{8}([A-Z0-9]{3})?$/;
const MICR_PATTERN = /^\d{9}$/;

// Single-character versions of the whole-string patterns above, for live-filtering each
// keystroke via <app-text-input [charPattern]> so a disallowed character can never be typed
// in the first place, instead of only being flagged by Validators.pattern after the fact.
const CUSTOMER_NAME_CHAR_PATTERN = /[A-Za-z0-9 .&'/-]/;
const CUSTOMER_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const POSTAL_CODE_CHAR_PATTERN = /[A-Za-z0-9 -]/;
const PERSON_NAME_CHAR_PATTERN = /[A-Za-z .'-]/;
const ACCOUNT_NUMBER_CHAR_PATTERN = /[A-Za-z0-9]/;
const IFSC_CHAR_PATTERN = /[A-Z0-9]/;
const SWIFT_CHAR_PATTERN = /[A-Z0-9]/;
const MICR_CHAR_PATTERN = /[0-9]/;
const PHONE_CHAR_PATTERN = /[0-9+]/;
const CREDIT_PERIOD_CHAR_PATTERN = /[0-9]/;
const CREDIT_LIMIT_CHAR_PATTERN = /[0-9.]/;

export interface CustomerSetupTab {
  label: string;
}

const TABS: CustomerSetupTab[] = [
  { label: 'Organization & Branch Scope' },
  { label: 'Basic Information' },
  { label: 'Address & Location' },
  { label: 'Contact Information' },
  { label: 'Tax & Registration' },
  { label: 'Bank Details' },
  { label: 'Commercial Terms' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab instead
// of the whole form. Address (index 2), Contact (index 3), Tax (index 4) and Bank Details (index
// 5) are validated separately, via their own FormArrays.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'associatedWith', 'branchId'],
  ['customerName', 'customerCode', 'displayName', 'customerTypeId', 'entityNatureId', 'businessDescription', 'website'],
  ['countryCode'],
  [],
  [],
  [],
  ['paymentTermsId', 'creditPeriodDays', 'creditLimit', 'currencyCode', 'remarks', 'customerStatus'],
];

// A fixed system status (a DB check constraint on customers.customer_status), not a common_masters
// list - the same two options the customer list page's own status filter already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ASSOCIATED_WITH_OPTIONS: SelectOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

const accountNumbersMatchValidator: ValidatorFn = (group) => {
  const accountNumber = group.get('accountNumber')?.value;
  const confirmAccountNumber = group.get('confirmAccountNumber')?.value;
  return accountNumber === confirmAccountNumber ? null : { mismatch: true };
};

function toSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.masterCode, label: master.masterName }));
}

@Component({
  selector: 'app-customer-setup-page',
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
  templateUrl: './customer-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly customerService = inject(CustomerService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly customerNameCharPattern = CUSTOMER_NAME_CHAR_PATTERN;
  protected readonly customerCodeCharPattern = CUSTOMER_CODE_CHAR_PATTERN;
  protected readonly postalCodeCharPattern = POSTAL_CODE_CHAR_PATTERN;
  protected readonly personNameCharPattern = PERSON_NAME_CHAR_PATTERN;
  protected readonly accountNumberCharPattern = ACCOUNT_NUMBER_CHAR_PATTERN;
  protected readonly ifscCharPattern = IFSC_CHAR_PATTERN;
  protected readonly swiftCharPattern = SWIFT_CHAR_PATTERN;
  protected readonly micrCharPattern = MICR_CHAR_PATTERN;
  protected readonly phoneCharPattern = PHONE_CHAR_PATTERN;
  protected readonly creditPeriodCharPattern = CREDIT_PERIOD_CHAR_PATTERN;
  protected readonly creditLimitCharPattern = CREDIT_LIMIT_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    associatedWith: ['organization' as 'organization' | 'branch', [Validators.required]],
    branchId: [''],
    customerName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(CUSTOMER_NAME_PATTERN)]],
    customerCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(CUSTOMER_CODE_PATTERN)]],
    displayName: ['', [Validators.maxLength(150), Validators.pattern(CUSTOMER_NAME_PATTERN)]],
    customerTypeId: ['', [Validators.required]],
    entityNatureId: [''],
    businessDescription: ['', [Validators.maxLength(500)]],
    website: ['', [Validators.maxLength(255), Validators.pattern(WEBSITE_PATTERN)]],
    // A single country shared by every address/tax registration entered for this customer - kept
    // as one top-level field (rather than per-row) so the State and Tax Type choices only need to
    // be loaded once, the same simplification Organization Setup already uses for its addresses.
    countryCode: ['', [Validators.required]],
    paymentTermsId: [''],
    creditPeriodDays: ['', [Validators.min(0)]],
    creditLimit: ['', [Validators.min(0)]],
    currencyCode: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new customer is always active); never required since
    // it always carries a default value.
    customerStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly addresses = this.formBuilder.array<ReturnType<typeof this.buildAddressGroup>>([]);
  protected readonly contacts = this.formBuilder.array<ReturnType<typeof this.buildContactGroup>>([]);
  protected readonly taxRegistrations = this.formBuilder.array<ReturnType<typeof this.buildTaxRegistrationGroup>>([]);
  protected readonly bankAccounts = this.formBuilder.array<ReturnType<typeof this.buildBankAccountGroup>>([]);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly customerTypes = signal<CommonMaster[]>([]);
  protected readonly entityNatures = signal<CommonMaster[]>([]);
  protected readonly countries = signal<Country[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);
  protected readonly availableTaxTypes = signal<CommonMaster[]>([]);
  // Official GST jurisdiction codes, used only to validate a GSTIN's own leading 2 digits - loaded
  // once, independent of the selected country, since it's an India-specific check gated by the
  // selected tax type (IN-GST) rather than by the address country.
  protected readonly gstStateCodes = signal<CommonMaster[]>([]);
  protected readonly paymentTerms = signal<CommonMaster[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);
  protected readonly accountTypes = signal<CommonMaster[]>([]);
  protected readonly accountPurposes = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly customerTypeOptions = computed(() => toSelectOptions(this.customerTypes()));
  protected readonly entityNatureOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.entityNatures())]);
  protected readonly gstStateCodeSet = computed(() => new Set(this.gstStateCodes().map((master) => master.masterCode)));
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly dialCodeOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.dialCode, label: `${country.name} (${country.dialCode})` })),
  );
  protected readonly stateOptions = computed(() => toSelectOptions(this.states()));
  protected readonly paymentTermsOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.paymentTerms())]);
  protected readonly currencyOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toCodeSelectOptions(this.currencies())]);
  protected readonly accountTypeOptions = computed(() => toSelectOptions(this.accountTypes()));
  protected readonly accountPurposeOptions = computed(() => toSelectOptions(this.accountPurposes()));
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly associatedWithOptions = ASSOCIATED_WITH_OPTIONS;

  // A plain signal, not a computed() over the control's value - tab 0's own template reads this
  // immediately, before "Associated With" ever changes, so a zero-dependency computed() would
  // cache that first (wrong) answer forever instead of reacting to later changes.
  protected readonly isBranchScoped = signal(false);

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedCustomerName = signal<string | null>(null);
  // Non-blocking notes the backend returned after a successful save (e.g. a PAN holder category
  // that doesn't match the declared Nature of Entity) - never block the save itself.
  protected readonly saveWarnings = signal<string[]>([]);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editCustomerId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Customer'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Customer Updated' : 'Customer Created';
    return this.isEditMode() ? 'Confirm Customer Changes' : 'Confirm Customer Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the customer is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  // Drives the stepper's progress-bar fill - 0% on the first tab, 100% once the last tab is active.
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
        // (rather than forcing an extra click on a dropdown with only one option) and leave
        // "Associated With" on its existing default of "Whole Organization". Skipped in edit mode
        // so this never races with applyEditDetail's own patchValue for the saved record.
        if (!this.isEditMode() && organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.loadStaticMaster('CUSTOMER_TYPE', this.customerTypes);
    this.loadStaticMaster('ENTITY_NATURE', this.entityNatures);
    this.loadStaticMaster('PAYMENT_TERMS', this.paymentTerms);
    this.loadStaticMaster('CURRENCY', this.currencies);
    this.loadStaticMaster('ACCOUNT_TYPE', this.accountTypes);
    this.loadStaticMaster('ACCOUNT_PURPOSE', this.accountPurposes);

    this.platformService
      .getMasters('GST_STATE_CODE', undefined, 'IN')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.gstStateCodes.set(masters));

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((countryCode) => this.onCountryChange(countryCode));
    this.form.controls.associatedWith.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onAssociatedWithChange());
    // A GSTIN's embedded PAN (characters 3-12) must match whatever's entered as the standalone PAN
    // registration - since that PAN can change independently, every GST row needs revalidating
    // whenever any tax registration's value changes, not just its own.
    this.taxRegistrations.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.revalidateDependentTaxControls());

    const routeCustomerId = this.route.snapshot.paramMap.get('customerId');
    if (routeCustomerId) {
      this.isEditMode.set(true);
      this.editCustomerId.set(routeCustomerId);
      this.loadingEditDetail.set(true);
      // Kept so tests can await prefill completing deterministically instead of racing microtasks.
      this.editModeReady = this.initializeEditMode(routeCustomerId);
    }
  }

  private async initializeEditMode(customerId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.customerService.getCustomerForEdit(customerId));
      if (!detail) {
        this.serverError.set('No customer was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  // Splits a stored E.164 number back into its dial code and local part for the split
  // dial-code/number field this form actually edits - the reverse of the concatenation
  // buildRequest() does to produce that stored value.
  private splitMobileNumber(fullNumber: string): { dialCode: string; local: string } {
    const candidates = [...new Set(this.countries().map((country) => country.dialCode))].sort((a, b) => b.length - a.length);
    const match = candidates.find((code) => fullNumber.startsWith(code));
    return match ? { dialCode: match, local: fullNumber.slice(match.length) } : { dialCode: '', local: fullNumber.replace(/^\+/, '') };
  }

  private async applyEditDetail(detail: CustomerEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        associatedWith: detail.branchId ? 'branch' : 'organization',
        customerName: detail.customerName,
        customerCode: detail.customerCode,
        displayName: detail.displayName ?? '',
        customerTypeId: detail.customerTypeId,
        entityNatureId: detail.entityNatureId ?? '',
        businessDescription: detail.businessDescription ?? '',
        website: detail.website ?? '',
        paymentTermsId: detail.paymentTermsId ?? '',
        creditPeriodDays: detail.creditPeriodDays !== undefined ? String(detail.creditPeriodDays) : '',
        creditLimit: detail.creditLimit !== undefined && detail.creditLimit !== null ? String(detail.creditLimit) : '',
        currencyCode: detail.currencyCode ?? '',
        remarks: detail.remarks ?? '',
        customerStatus: detail.customerStatus,
      },
      { emitEvent: false },
    );

    this.isBranchScoped.set(!!detail.branchId);
    await this.loadBranchOptions(detail.organizationId);
    if (detail.branchId) {
      this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });
    }

    // Every address this form saves carries the same country - derived here from the first saved
    // address, since that's how this UI always stores them.
    const countryCode = detail.addresses[0]?.countryCode ?? '';

    // Triggers onCountryChange via the valueChanges subscription (default emitEvent), which is
    // what actually loads the state/tax-type masters for this country - safe to fire now since
    // taxRegistrations is still empty, so its "changing country clears tax registrations" confirm
    // never fires.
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
      const mobile = contact.mobileNumber ? this.splitMobileNumber(contact.mobileNumber) : { dialCode: '', local: '' };
      const group = this.buildContactGroup();
      group.patchValue({
        contactPerson: contact.contactPerson,
        designation: contact.designation ?? '',
        dialCode: mobile.dialCode,
        mobileNumberLocal: mobile.local,
        alternateMobileNumber: contact.alternateMobileNumber ?? '',
        email: contact.email ?? '',
        landlineNumber: contact.landlineNumber ?? '',
      });
      this.contacts.push(group);
    }

    const taxTypes = await firstValueFrom(this.platformService.getMasters('TAX_TYPE', undefined, countryCode));
    this.availableTaxTypes.set(taxTypes);
    this.clearTaxRegistrations();
    for (const tax of detail.taxRegistrations) {
      const taxType = taxTypes.find((candidate) => candidate.id === tax.taxTypeId);
      if (!taxType) continue;
      const group = this.buildTaxRegistrationGroup(taxType);
      group.patchValue({
        registrationNumber: tax.registrationNumber ?? '',
        effectiveDate: tax.effectiveDate ?? '',
        expiryDate: tax.expiryDate ?? '',
      });
      this.taxRegistrations.push(group);
    }

    this.bankAccounts.clear();
    for (const account of detail.bankAccounts) {
      const group = this.buildBankAccountGroup();
      group.patchValue({ ...account, confirmAccountNumber: account.accountNumber });
      this.bankAccounts.push(group);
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

  private onAssociatedWithChange(): void {
    const isBranch = this.form.controls.associatedWith.value === 'branch';
    this.isBranchScoped.set(isBranch);
    if (!isBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
  }

  private onCountryChange(countryCode: string): void {
    if (!countryCode) {
      this.states.set([]);
      this.availableTaxTypes.set([]);
      this.clearTaxRegistrations();
      return;
    }

    if (this.taxRegistrations.length > 0) {
      const confirmed = window.confirm('Changing the country will clear the tax registrations you already entered. Continue?');
      if (!confirmed) return;
    }

    this.clearTaxRegistrations();
    for (const address of this.addresses.controls) {
      address.controls.stateId.setValue('');
    }

    this.platformService
      .getMasters('STATE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((states) => this.states.set(states));

    this.platformService
      .getMasters('TAX_TYPE', undefined, countryCode)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((taxTypes) => this.availableTaxTypes.set(taxTypes));
  }

  private buildAddressGroup() {
    return this.formBuilder.nonNullable.group({
      addressLine1: ['', [Validators.required, Validators.maxLength(150)]],
      addressLine2: ['', [Validators.maxLength(150)]],
      stateId: ['', [Validators.required]],
      district: ['', [Validators.maxLength(100)]],
      city: ['', [Validators.required, Validators.maxLength(100)]],
      postalCode: ['', [Validators.minLength(3), Validators.maxLength(20), Validators.pattern(POSTAL_CODE_PATTERN)]],
    });
  }

  private buildContactGroup() {
    return this.formBuilder.nonNullable.group({
      contactPerson: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(PERSON_NAME_PATTERN)]],
      designation: ['', [Validators.maxLength(100)]],
      dialCode: [''],
      mobileNumberLocal: ['', [Validators.pattern(MOBILE_LOCAL_PATTERN)]],
      alternateMobileNumber: ['', [Validators.maxLength(16), Validators.pattern(/^\+?[1-9]\d{7,14}$/)]],
      email: ['', [Validators.email, Validators.maxLength(254)]],
      landlineNumber: ['', [Validators.maxLength(20)]],
    });
  }

  private buildTaxRegistrationGroup(taxType: CommonMaster) {
    const metadata = (taxType.metadata ?? {}) as TaxTypeMetadata;
    const registrationNumberValidators: ValidatorFn[] = [Validators.maxLength(metadata.maxLength ?? 50)];
    if (metadata.registrationRequired) {
      registrationNumberValidators.push(Validators.required);
    }
    if (metadata.minLength) {
      registrationNumberValidators.push(Validators.minLength(metadata.minLength));
    }
    registrationNumberValidators.push((control) => this.indianTaxIdValidatorFn(taxType, control.value as string));

    return this.formBuilder.nonNullable.group({
      taxTypeId: [taxType.id],
      registrationNumber: ['', registrationNumberValidators],
      effectiveDate: [''],
      expiryDate: [''],
    });
  }

  // Mirrors (UX-only - the backend remains authoritative) the Indian GSTIN/PAN/TAN structural,
  // checksum and cross-field rules from indian-tax-id.util.ts for whichever tax type this row is.
  private indianTaxIdValidatorFn(taxType: CommonMaster, rawValue: string): { indianTaxId: string } | null {
    const value = normalizeIndianTaxId(rawValue ?? '');
    if (!value) return null;
    const message = checkIndianTaxId({
      masterCode: taxType.masterCode,
      label: this.taxTypeMetadata(taxType).fieldLabel || taxType.masterName,
      value,
      siblingPan: this.siblingPanValue(),
      validGstStateCodes: this.gstStateCodeSet(),
    });
    return message ? { indianTaxId: message } : null;
  }

  private taxTypeMasterCode(taxTypeId: string): string | undefined {
    return this.availableTaxTypes().find((candidate) => candidate.id === taxTypeId)?.masterCode;
  }

  private siblingPanValue(): string | null {
    const panRow = this.taxRegistrations.controls.find((row) => this.taxTypeMasterCode(row.controls.taxTypeId.value) === 'IN-PAN');
    if (!panRow) return null;
    const normalized = normalizeIndianTaxId(panRow.controls.registrationNumber.value ?? '');
    return normalized || null;
  }

  // Re-runs only the GST row(s)' own validator, since a GSTIN's embedded PAN (and nothing else
  // here) depends on a sibling control's value - onlySelf/no-emit so this can't recurse back into
  // the valueChanges subscription that calls it.
  private revalidateDependentTaxControls(): void {
    for (const row of this.taxRegistrations.controls) {
      if (this.taxTypeMasterCode(row.controls.taxTypeId.value) === 'IN-GST') {
        row.controls.registrationNumber.updateValueAndValidity({ onlySelf: true, emitEvent: false });
      }
    }
  }

  private buildBankAccountGroup() {
    return this.formBuilder.nonNullable.group(
      {
        bankName: ['', [Validators.required, Validators.maxLength(150)]],
        bankBranchName: ['', [Validators.required, Validators.maxLength(150)]],
        accountHolderName: ['', [Validators.required, Validators.maxLength(150), Validators.pattern(PERSON_NAME_PATTERN)]],
        accountNumber: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(34), Validators.pattern(ACCOUNT_NUMBER_PATTERN)]],
        confirmAccountNumber: ['', [Validators.required]],
        accountTypeId: ['', [Validators.required]],
        ifscCode: ['', [Validators.pattern(IFSC_PATTERN)]],
        swiftCode: ['', [Validators.pattern(SWIFT_PATTERN)]],
        micrCode: ['', [Validators.pattern(MICR_PATTERN)]],
        bankAddress: ['', [Validators.maxLength(250)]],
        countryCode: ['', [Validators.required]],
        currencyCode: ['', [Validators.required]],
        accountPurposeId: ['', [Validators.required]],
        isPrimaryAccount: [false],
        remarks: ['', [Validators.maxLength(500)]],
      },
      { validators: accountNumbersMatchValidator },
    );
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

  protected addBankAccount(): void {
    this.bankAccounts.push(this.buildBankAccountGroup());
  }

  protected removeBankAccount(index: number): void {
    this.bankAccounts.removeAt(index);
  }

  protected bankAccountError(index: number, field: string, messages: FieldErrorMessages): string | null {
    return this.fieldError(this.bankAccounts.at(index).get(field), messages);
  }

  protected confirmAccountNumberError(index: number): string | null {
    const group = this.bankAccounts.at(index);
    const control = group.get('confirmAccountNumber');
    if (!control || !(control.touched || control.dirty)) return null;
    if (group.hasError('mismatch')) return 'Account Number and Confirm Account Number do not match';
    return this.fieldError(control, { required: 'Please confirm the account number' });
  }

  protected taxTypeMetadata(taxType: CommonMaster): TaxTypeMetadata {
    return (taxType.metadata ?? {}) as TaxTypeMetadata;
  }

  protected isTaxTypeSelected(taxTypeId: string): boolean {
    return this.taxRegistrations.controls.some((group) => group.controls.taxTypeId.value === taxTypeId);
  }

  protected taxRegistrationIndex(taxTypeId: string): number {
    return this.taxRegistrations.controls.findIndex((group) => group.controls.taxTypeId.value === taxTypeId);
  }

  protected toggleTaxType(taxType: CommonMaster, checked: boolean): void {
    const index = this.taxRegistrationIndex(taxType.id);
    if (checked && index === -1) {
      this.taxRegistrations.push(this.buildTaxRegistrationGroup(taxType));
    } else if (!checked && index !== -1) {
      this.taxRegistrations.removeAt(index);
    }
  }

  private clearTaxRegistrations(): void {
    while (this.taxRegistrations.length > 0) {
      this.taxRegistrations.removeAt(0);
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

  protected customerNameError(): string | null {
    return this.fieldError(this.form.controls.customerName, {
      required: 'Customer name is required',
      minlength: 'Customer name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and & . - ' / are allowed",
    });
  }

  protected customerCodeError(): string | null {
    return this.fieldError(this.form.controls.customerCode, {
      required: 'Customer code is required',
      minlength: 'Customer code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected displayNameError(): string | null {
    return this.fieldError(this.form.controls.displayName, { pattern: "Only letters, numbers, spaces and & . - ' / are allowed" });
  }

  protected customerTypeIdError(): string | null {
    return this.fieldError(this.form.controls.customerTypeId, { required: 'Please select a customer type' });
  }

  protected websiteError(): string | null {
    return this.fieldError(this.form.controls.website, { pattern: 'Enter a valid website URL, e.g. https://example.com' });
  }

  protected countryCodeError(): string | null {
    return this.fieldError(this.form.controls.countryCode, { required: 'Please select a country' });
  }

  protected creditPeriodDaysError(): string | null {
    const control = this.form.controls.creditPeriodDays;
    if (!control || !(control.touched || control.dirty) || !control.invalid) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    return 'Credit period cannot be negative';
  }

  protected creditLimitError(): string | null {
    const control = this.form.controls.creditLimit;
    if (!control || !(control.touched || control.dirty) || !control.invalid) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    return 'Credit limit cannot be negative';
  }

  protected async goToCustomerList(): Promise<void> {
    await this.router.navigate(['/dashboard/customers']);
  }

  private buildRequest(): UpdateCustomerRequest {
    const value = this.form.getRawValue();

    const addresses: CreateAddressRequest[] = this.addresses.controls.map((group) => {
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

    const contacts: CreateContactRequest[] = this.contacts.controls.map((group) => {
      const contactValue = group.getRawValue();
      return {
        contactPerson: contactValue.contactPerson,
        designation: contactValue.designation || undefined,
        mobileNumber: contactValue.dialCode && contactValue.mobileNumberLocal ? `${contactValue.dialCode}${contactValue.mobileNumberLocal}` : undefined,
        alternateMobileNumber: contactValue.alternateMobileNumber || undefined,
        email: contactValue.email || undefined,
        landlineNumber: contactValue.landlineNumber || undefined,
      };
    });

    const taxRegistrations: CreateTaxRegistrationRequest[] = this.taxRegistrations.controls.map((group) => {
      const taxValue = group.getRawValue();
      return {
        taxTypeId: taxValue.taxTypeId,
        registrationNumber: taxValue.registrationNumber || undefined,
        effectiveDate: taxValue.effectiveDate || undefined,
        expiryDate: taxValue.expiryDate || undefined,
      };
    });

    const bankAccounts: CreateBankAccountRequest[] = this.bankAccounts.controls.map((group) => {
      const accountValue = group.getRawValue();
      return {
        bankName: accountValue.bankName,
        bankBranchName: accountValue.bankBranchName,
        accountHolderName: accountValue.accountHolderName,
        accountNumber: accountValue.accountNumber,
        confirmAccountNumber: accountValue.confirmAccountNumber,
        accountTypeId: accountValue.accountTypeId,
        ifscCode: accountValue.ifscCode || undefined,
        swiftCode: accountValue.swiftCode || undefined,
        micrCode: accountValue.micrCode || undefined,
        bankAddress: accountValue.bankAddress || undefined,
        countryCode: accountValue.countryCode,
        currencyCode: accountValue.currencyCode,
        accountPurposeId: accountValue.accountPurposeId,
        isPrimaryAccount: accountValue.isPrimaryAccount,
        remarks: accountValue.remarks || undefined,
      };
    });

    return {
      organizationId: value.organizationId,
      branchId: value.associatedWith === 'branch' ? value.branchId || undefined : undefined,
      customerTypeId: value.customerTypeId,
      entityNatureId: value.entityNatureId || undefined,
      customerName: value.customerName,
      displayName: value.displayName || undefined,
      customerCode: value.customerCode,
      businessDescription: value.businessDescription || undefined,
      website: value.website || undefined,
      addresses,
      contacts,
      taxRegistrations,
      paymentTermsId: value.paymentTermsId || undefined,
      creditPeriodDays: value.creditPeriodDays ? Number(value.creditPeriodDays) : undefined,
      creditLimit: value.creditLimit ? Number(value.creditLimit) : undefined,
      currencyCode: value.currencyCode || undefined,
      remarks: value.remarks || undefined,
      bankAccounts,
      customerStatus: this.isEditMode() ? value.customerStatus : undefined,
    };
  }

  // Maps the backend's nested request-shape field names within each repeated address/contact/bank
  // account (e.g. "addresses.0.stateId") back to this row's FormGroup control names.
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
    designation: 'designation',
    mobileNumber: 'mobileNumberLocal',
    alternateMobileNumber: 'alternateMobileNumber',
    email: 'email',
    landlineNumber: 'landlineNumber',
  };

  private static readonly BANK_FIELD_MAP: Record<string, string> = {
    bankName: 'bankName',
    bankBranchName: 'bankBranchName',
    accountHolderName: 'accountHolderName',
    accountNumber: 'accountNumber',
    confirmAccountNumber: 'confirmAccountNumber',
    accountTypeId: 'accountTypeId',
    ifscCode: 'ifscCode',
    swiftCode: 'swiftCode',
    micrCode: 'micrCode',
    bankAddress: 'bankAddress',
    countryCode: 'countryCode',
    currencyCode: 'currencyCode',
    accountPurposeId: 'accountPurposeId',
    isPrimaryAccount: 'isPrimaryAccount',
    remarks: 'remarks',
  };

  private resolveControl(field: string) {
    if (field.startsWith('addresses.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      if (name === 'countryCode') return this.form.controls.countryCode;
      const mapped = CustomerSetupPage.ADDRESS_FIELD_MAP[name];
      return mapped && index < this.addresses.length ? this.addresses.at(index).get(mapped) : null;
    }

    if (field.startsWith('contacts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = CustomerSetupPage.CONTACT_FIELD_MAP[name];
      return mapped && index < this.contacts.length ? this.contacts.at(index).get(mapped) : null;
    }

    if (field.startsWith('taxRegistrations.')) {
      return this.taxRegistrations.get(field.slice('taxRegistrations.'.length));
    }

    if (field.startsWith('bankAccounts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = CustomerSetupPage.BANK_FIELD_MAP[name];
      return mapped && index < this.bankAccounts.length ? this.bankAccounts.at(index).get(mapped) : null;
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

    if (index === 0 && this.isBranchScoped() && !this.form.controls.branchId.value) {
      valid = false;
    }

    if (index === 2) {
      this.addresses.markAllAsTouched();
      if (this.addresses.invalid) valid = false;
    }

    if (index === 3) {
      this.contacts.markAllAsTouched();
      if (this.contacts.invalid) valid = false;
    }

    if (index === 4) {
      this.taxRegistrations.markAllAsTouched();
      if (this.taxRegistrations.invalid) valid = false;
    }

    if (index === 5) {
      this.bankAccounts.markAllAsTouched();
      if (this.bankAccounts.invalid) valid = false;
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
    return (
      this.form.invalid ||
      this.addresses.invalid ||
      this.contacts.invalid ||
      this.taxRegistrations.invalid ||
      this.bankAccounts.invalid ||
      (this.isBranchScoped() && !this.form.controls.branchId.value)
    );
  }

  private firstInvalidTabIndex(): number {
    if (this.isBranchScoped() && !this.form.controls.branchId.value) return 0;
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      const flatInvalid = TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid);
      const arrayInvalid =
        (index === 2 && this.addresses.invalid) ||
        (index === 3 && this.contacts.invalid) ||
        (index === 4 && this.taxRegistrations.invalid) ||
        (index === 5 && this.bankAccounts.invalid);
      if (flatInvalid || arrayInvalid) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    if (field.startsWith('bankAccounts.')) return 5;
    if (field.startsWith('taxRegistrations.')) return 4;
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
    this.taxRegistrations.markAllAsTouched();
    this.bankAccounts.markAllAsTouched();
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
      associatedWith: value.associatedWith === 'branch' ? findLabel(this.branchOptions(), value.branchId) : 'Whole Organization',
      customerName: value.customerName,
      displayName: value.displayName || null,
      customerCode: value.customerCode,
      customerType: findLabel(this.customerTypeOptions(), value.customerTypeId),
      address: primaryAddress ? `${primaryAddress.addressLine1}, ${primaryAddress.city}` : '',
      country: findLabel(this.countryOptions(), value.countryCode),
      addressCount: this.addresses.length,
      contactCount: this.contacts.length,
      taxRegistrationCount: this.taxRegistrations.length,
      bankAccountCount: this.bankAccounts.length,
      creditLimit: value.creditLimit || null,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.customerStatus) : null,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);
    this.saveWarnings.set([]);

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
      const customerId = this.editCustomerId();
      const saved = this.isEditMode() && customerId
        ? await this.customerService.updateCustomer(customerId, request)
        : await this.customerService.createCustomer(request);

      this.savedCustomerName.set(saved.item.displayName || saved.item.customerName);
      this.saveWarnings.set(saved.warnings);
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
    await this.router.navigate(['/dashboard/customers']);
  }
}
