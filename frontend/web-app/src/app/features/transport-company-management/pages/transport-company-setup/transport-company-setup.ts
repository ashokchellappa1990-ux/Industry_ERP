import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { TransportCompanyService } from '../../../../core/services/transport-company.service';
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
import type { CreateAddressRequest, CreateContactRequest } from '../../../../shared/models/supplier.model';
import type { TransportCompanyEditDetail, UpdateTransportCompanyRequest } from '../../../../shared/models/transport-company.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import type { FieldErrorMessages } from '../../../../shared/utilities/form-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../../shared/utilities/indian-tax-id.util';

const CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9 -]+$/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const POSTAL_CODE_CHAR_PATTERN = /[A-Za-z0-9 -]/;
const PERSON_NAME_CHAR_PATTERN = /[A-Za-z .'-]/;
const PHONE_CHAR_PATTERN = /[0-9+]/;
const MOBILE_LOCAL_PATTERN = /^\d{4,14}$/;

export interface TransportCompanySetupTab {
  label: string;
}

const TABS: TransportCompanySetupTab[] = [
  { label: 'Organization & Ownership' },
  { label: 'Basic Information' },
  { label: 'Address & Location' },
  { label: 'Contact Information' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab instead
// of the whole form. Addresses (index 2) and Contacts (index 3) are validated via their own
// FormArrays instead.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'associatedWith', 'branchId'],
  ['transportCompanyCode', 'transportCompanyName', 'gstin', 'remarks'],
  ['countryCode'],
  [],
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ASSOCIATED_WITH_OPTIONS: SelectOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

@Component({
  selector: 'app-transport-company-setup-page',
  imports: [ReactiveFormsModule, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent],
  templateUrl: './transport-company-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransportCompanySetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly platformService = inject(PlatformService);
  private readonly transportCompanyService = inject(TransportCompanyService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;
  protected readonly codeCharPattern = CODE_CHAR_PATTERN;
  protected readonly postalCodeCharPattern = POSTAL_CODE_CHAR_PATTERN;
  protected readonly personNameCharPattern = PERSON_NAME_CHAR_PATTERN;
  protected readonly phoneCharPattern = PHONE_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    associatedWith: ['organization' as 'organization' | 'branch', [Validators.required]],
    branchId: [''],
    transportCompanyCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40), Validators.pattern(CODE_PATTERN)]],
    transportCompanyName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    gstin: ['', [Validators.maxLength(20), (control) => this.gstinValidatorFn(control.value as string)]],
    // Shared by every address entered below - same simplification Supplier Setup uses.
    countryCode: ['', [Validators.required]],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new transport company is always active).
    transportCompanyStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly addresses = this.formBuilder.array<ReturnType<typeof this.buildAddressGroup>>([]);
  protected readonly contacts = this.formBuilder.array<ReturnType<typeof this.buildContactGroup>>([]);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly countries = signal<Country[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);
  // Official GST jurisdiction codes, used only to validate the GSTIN's own leading 2 digits.
  protected readonly gstStateCodes = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly gstStateCodeSet = computed(() => new Set(this.gstStateCodes().map((master) => master.masterCode)));
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly dialCodeOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.dialCode, label: `${country.name} (${country.dialCode})` })),
  );
  protected readonly stateOptions = computed(() => this.states().map((master) => ({ value: master.id, label: master.masterName })));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly associatedWithOptions = ASSOCIATED_WITH_OPTIONS;

  // A plain signal, not a computed() over the control's value - this page's own tab 0 template
  // reads this immediately, before "Associated With" ever changes, so a zero-dependency computed()
  // would cache that first (wrong) answer forever instead of reacting to later changes.
  protected readonly isBranchScoped = signal(false);

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedTransportCompanyName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editTransportCompanyId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Transport Company'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Transport Company Updated' : 'Transport Company Created';
    return this.isEditMode() ? 'Confirm Transport Company Changes' : 'Confirm Transport Company Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode()
      ? 'Please review the details below before the changes are saved.'
      : 'Please review the details below before the transport company is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  constructor() {
    this.addresses.push(this.buildAddressGroup());

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.countries.set(countries));

    this.platformService
      .getMasters('GST_STATE_CODE', undefined, 'IN')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.gstStateCodes.set(masters));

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

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.associatedWith.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onAssociatedWithChange());
    this.form.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((countryCode) => this.onCountryChange(countryCode));

    const routeTransportCompanyId = this.route.snapshot.paramMap.get('transportCompanyId');
    if (routeTransportCompanyId) {
      this.isEditMode.set(true);
      this.editTransportCompanyId.set(routeTransportCompanyId);
      this.loadingEditDetail.set(true);
      void this.initializeEditMode(routeTransportCompanyId);
    }
  }

  private async initializeEditMode(transportCompanyId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.transportCompanyService.getTransportCompanyForEdit(transportCompanyId));
      if (!detail) {
        this.serverError.set('No transport company was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  // Splits a stored E.164 number back into its dial code and local part - the reverse of the
  // concatenation buildRequest() does to produce that stored value.
  private splitMobileNumber(fullNumber: string): { dialCode: string; local: string } {
    const candidates = [...new Set(this.countries().map((country) => country.dialCode))].sort((a, b) => b.length - a.length);
    const match = candidates.find((code) => fullNumber.startsWith(code));
    return match ? { dialCode: match, local: fullNumber.slice(match.length) } : { dialCode: '', local: fullNumber.replace(/^\+/, '') };
  }

  private async applyEditDetail(detail: TransportCompanyEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        associatedWith: detail.branchId ? 'branch' : 'organization',
        transportCompanyCode: detail.transportCompanyCode,
        transportCompanyName: detail.transportCompanyName,
        gstin: detail.gstin ?? '',
        remarks: detail.remarks ?? '',
        transportCompanyStatus: detail.transportCompanyStatus,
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
    if (this.addresses.length === 0) {
      this.addresses.push(this.buildAddressGroup());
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

  // Mirrors (UX-only - the backend remains authoritative) the GSTIN structural/checksum rule from
  // indian-tax-id.util.ts. There's no sibling PAN field on this form, so that cross-check is
  // skipped (the backend doesn't need one here either - a transport company has no separate PAN).
  private gstinValidatorFn(rawValue: string): { indianTaxId: string } | null {
    const value = normalizeIndianTaxId(rawValue ?? '');
    if (!value) return null;
    const message = checkIndianTaxId({
      masterCode: 'IN-GST',
      label: 'GSTIN',
      value,
      siblingPan: null,
      validGstStateCodes: this.gstStateCodeSet(),
    });
    return message ? { indianTaxId: message } : null;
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
    const control = this.form.controls.branchId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.isBranchScoped() && !control.value) return 'Please select a branch';
    return null;
  }

  protected transportCompanyCodeError(): string | null {
    return this.fieldError(this.form.controls.transportCompanyCode, {
      required: 'Transport Company Code is required',
      minlength: 'Transport Company Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected transportCompanyNameError(): string | null {
    return this.fieldError(this.form.controls.transportCompanyName, {
      required: 'Transport Company Name is required',
      minlength: 'Transport Company Name must be at least 2 characters long',
    });
  }

  protected gstinError(): string | null {
    const control = this.form.controls.gstin;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (control.hasError('indianTaxId')) return control.getError('indianTaxId') as string;
    return null;
  }

  protected countryCodeError(): string | null {
    return this.fieldError(this.form.controls.countryCode, { required: 'Please select a country' });
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/transport-companies']);
  }

  private buildRequest(): UpdateTransportCompanyRequest {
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

    return {
      organizationId: value.organizationId,
      branchId: value.associatedWith === 'branch' ? value.branchId || undefined : undefined,
      transportCompanyCode: value.transportCompanyCode,
      transportCompanyName: value.transportCompanyName,
      gstin: value.gstin || undefined,
      addresses,
      contacts,
      remarks: value.remarks || undefined,
      transportCompanyStatus: this.isEditMode() ? value.transportCompanyStatus : undefined,
    };
  }

  // Maps the backend's nested request-shape field names within each repeated address/contact (e.g.
  // "addresses.0.stateId") back to this row's FormGroup control names.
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

  private resolveControl(field: string) {
    if (field.startsWith('addresses.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      if (name === 'countryCode') return this.form.controls.countryCode;
      const mapped = TransportCompanySetupPage.ADDRESS_FIELD_MAP[name];
      return mapped && index < this.addresses.length ? this.addresses.at(index).get(mapped) : null;
    }

    if (field.startsWith('contacts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = TransportCompanySetupPage.CONTACT_FIELD_MAP[name];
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
      (this.isBranchScoped() && !this.form.controls.branchId.value)
    );
  }

  private firstInvalidTabIndex(): number {
    if (this.isBranchScoped() && !this.form.controls.branchId.value) return 0;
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
      branch: value.associatedWith === 'branch' ? findLabel(this.branchOptions(), value.branchId) : 'Whole Organization',
      transportCompanyCode: value.transportCompanyCode,
      transportCompanyName: value.transportCompanyName,
      gstin: value.gstin || '—',
      address: primaryAddress ? `${primaryAddress.addressLine1}, ${primaryAddress.city}` : '',
      country: findLabel(this.countryOptions(), value.countryCode),
      addressCount: this.addresses.length,
      contactCount: this.contacts.length,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.transportCompanyStatus) : null,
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
      const transportCompanyId = this.editTransportCompanyId();
      const saved =
        this.isEditMode() && transportCompanyId
          ? await this.transportCompanyService.updateTransportCompany(transportCompanyId, request)
          : await this.transportCompanyService.createTransportCompany(request);

      this.savedTransportCompanyName.set(saved.transportCompanyName);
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
    await this.router.navigate(['/dashboard/transport-companies']);
  }
}
