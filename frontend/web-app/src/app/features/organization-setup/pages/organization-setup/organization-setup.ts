import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { FileDropzoneComponent } from '../../../../shared/components/file-dropzone/file-dropzone';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster, TaxTypeMetadata } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type {
  CreateAddressRequest,
  CreateContactRequest,
  CreateTaxRegistrationRequest,
  OrganizationEditDetail,
  UpdateOrganizationRequest,
} from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import type { FieldErrorMessages } from '../../../../shared/utilities/form-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../../shared/utilities/indian-tax-id.util';

const MOBILE_LOCAL_PATTERN = /^\d{4,14}$/;
const ORGANIZATION_CODE_PATTERN = /^[A-Z0-9-]+$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9 -]+$/;
const ORGANIZATION_NAME_PATTERN = /^[A-Za-z0-9 .,&'()-]+$/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

// Single-character versions of the whole-string patterns above, for live-filtering each
// keystroke via <app-text-input [charPattern]> so a disallowed character can never be typed
// in the first place, instead of only being flagged by Validators.pattern after the fact.
export const ORGANIZATION_NAME_CHAR_PATTERN = /[A-Za-z0-9 .,&'()-]/;
export const ORGANIZATION_CODE_CHAR_PATTERN = /[A-Z0-9-]/;
export const POSTAL_CODE_CHAR_PATTERN = /[A-Za-z0-9 -]/;
export const PERSON_NAME_CHAR_PATTERN = /[A-Za-z .'-]/;

export interface OrganizationSetupTab {
  label: string;
}

const TABS: OrganizationSetupTab[] = [
  { label: 'Basic Information' },
  { label: 'Regional Settings' },
  { label: 'Tax Registration' },
  { label: 'Contact Details' },
  { label: 'Address' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab
// instead of the whole form. Tax Registration (index 2) and Address (index 4) are validated
// separately, via their own FormArrays; Contact Details (index 3) additionally validates the
// additionalContacts FormArray alongside these flat primary-contact fields.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationName', 'organizationCode', 'organizationTypeId', 'industryTypeId', 'entityNatureId', 'website'],
  ['countryCode', 'baseCurrencyCode', 'timezone', 'dateFormat', 'numberFormat', 'languageCode'],
  [],
  ['primaryContactPerson', 'businessEmail', 'contactDialCode', 'mobileNumberLocal', 'alternateContactNumber'],
  [],
];

// Not a common_masters-driven list - active/inactive is a fixed system status (a DB check
// constraint on organizations.organization_status), the same two fixed options the organization
// list page's own status filter already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

function suggestOrganizationCode(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
}

function toSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.masterCode, label: master.masterName }));
}

@Component({
  selector: 'app-organization-setup-page',
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    FileDropzoneComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './organization-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly organizationNameCharPattern = ORGANIZATION_NAME_CHAR_PATTERN;
  protected readonly organizationCodeCharPattern = ORGANIZATION_CODE_CHAR_PATTERN;
  protected readonly postalCodeCharPattern = POSTAL_CODE_CHAR_PATTERN;
  protected readonly personNameCharPattern = PERSON_NAME_CHAR_PATTERN;
  protected readonly phoneCharPattern = /[0-9+]/;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(ORGANIZATION_NAME_PATTERN)]],
    displayName: ['', [Validators.maxLength(100), Validators.pattern(ORGANIZATION_NAME_PATTERN)]],
    organizationCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(ORGANIZATION_CODE_PATTERN)]],
    organizationTypeId: ['', [Validators.required]],
    industryTypeId: ['', [Validators.required]],
    entityNatureId: [''],
    businessDescription: ['', [Validators.maxLength(500)]],
    website: ['', [Validators.maxLength(255), Validators.pattern(/^https?:\/\/.+/)]],
    countryCode: ['', [Validators.required]],
    baseCurrencyCode: ['', [Validators.required]],
    timezone: ['', [Validators.required]],
    dateFormat: ['', [Validators.required]],
    numberFormat: ['', [Validators.required]],
    languageCode: ['', [Validators.required]],
    primaryContactPerson: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100), Validators.pattern(PERSON_NAME_PATTERN)]],
    businessEmail: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    contactDialCode: ['', [Validators.required]],
    mobileNumberLocal: ['', [Validators.required, Validators.pattern(MOBILE_LOCAL_PATTERN)]],
    alternateContactNumber: ['', [Validators.maxLength(16), Validators.pattern(/^\+?[1-9]\d{7,14}$/)]],
    // Edit-only (hidden on create - a brand new organization is always active); never required
    // since it always carries a default value.
    organizationStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly taxRegistrations = this.formBuilder.array<
    ReturnType<typeof this.buildTaxRegistrationGroup>
  >([]);

  protected readonly addresses = this.formBuilder.array<ReturnType<typeof this.buildAddressGroup>>([]);
  protected readonly additionalContacts = this.formBuilder.array<ReturnType<typeof this.buildContactGroup>>([]);

  private organizationCodeTouchedManually = false;

  protected readonly countries = signal<Country[]>([]);
  protected readonly organizationTypes = signal<CommonMaster[]>([]);
  protected readonly industryTypes = signal<CommonMaster[]>([]);
  protected readonly entityNatures = signal<CommonMaster[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);
  protected readonly timeZones = signal<CommonMaster[]>([]);
  protected readonly dateFormats = signal<CommonMaster[]>([]);
  protected readonly numberFormats = signal<CommonMaster[]>([]);
  protected readonly languages = signal<CommonMaster[]>([]);
  protected readonly addressTypes = signal<CommonMaster[]>([]);
  protected readonly taxRegistrationStatuses = signal<CommonMaster[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);
  protected readonly availableTaxTypes = signal<CommonMaster[]>([]);
  // Official GST jurisdiction codes, used only to validate a GSTIN's own leading 2 digits - loaded
  // once, independent of the selected country, since it's an India-specific check gated by the
  // selected tax type (IN-GST) rather than by the address country.
  protected readonly gstStateCodes = signal<CommonMaster[]>([]);

  protected readonly countryOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.iso2, label: country.name })),
  );
  protected readonly dialCodeOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.dialCode, label: `${country.name} (${country.dialCode})` })),
  );
  protected readonly organizationTypeOptions = computed(() => toSelectOptions(this.organizationTypes()));
  protected readonly industryTypeOptions = computed(() => toSelectOptions(this.industryTypes()));
  protected readonly entityNatureOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.entityNatures())]);
  protected readonly gstStateCodeSet = computed(() => new Set(this.gstStateCodes().map((master) => master.masterCode)));
  protected readonly currencyOptions = computed(() => toCodeSelectOptions(this.currencies()));
  protected readonly timeZoneOptions = computed(() => toCodeSelectOptions(this.timeZones()));
  protected readonly dateFormatOptions = computed(() => toCodeSelectOptions(this.dateFormats()));
  protected readonly numberFormatOptions = computed(() => toCodeSelectOptions(this.numberFormats()));
  protected readonly languageOptions = computed(() => toCodeSelectOptions(this.languages()));
  protected readonly addressTypeOptions = computed(() => toSelectOptions(this.addressTypes()));
  protected readonly taxRegistrationStatusOptions = computed(() => toSelectOptions(this.taxRegistrationStatuses()));
  protected readonly stateOptions = computed(() => toSelectOptions(this.states()));
  protected readonly statusOptions = STATUS_OPTIONS;

  // A plain method, not a computed() - it reads the countryCode form control's live value,
  // which isn't itself a signal, so a computed() here would memoize a stale result instead of
  // re-evaluating as the user changes the Country dropdown.
  protected selectedCountryName(): string | null {
    const code = this.form.controls.countryCode.value;
    if (!code) return null;
    return this.countryOptions().find((option) => option.value === code)?.label ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly creationSucceeded = signal(false);
  protected readonly createdOrganizationName = signal<string | null>(null);
  protected readonly logoUploadWarning = signal(false);
  // Non-blocking notes the backend returned after a successful save (e.g. a PAN holder category
  // that doesn't match the declared Nature of Entity) - never block the save itself.
  protected readonly saveWarnings = signal<string[]>([]);

  // Edit mode: same form, same component, pre-filled from the organization the user already set
  // up - entered via /dashboard/organization-setup?edit=true from the list page's Edit action.
  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editOrganizationId = signal<string | null>(null);
  protected readonly existingLogoPresent = signal(false);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Organization'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.creationSucceeded()) return this.isEditMode() ? 'Organization Updated' : 'Organization Created';
    return this.isEditMode() ? 'Confirm Organization Changes' : 'Confirm Organization Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode()
      ? 'Please review the details below before the changes are saved.'
      : 'Please review the details below before the organization is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  protected readonly selectedLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);
  protected readonly logoFileError = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeLogoPreview());

    this.addresses.push(this.buildAddressGroup());

    this.platformService
      .getCountries()
      .pipe(takeUntilDestroyed())
      .subscribe((countries) => this.countries.set(countries));

    this.loadStaticMaster('ORGANIZATION_TYPE', this.organizationTypes);
    this.loadStaticMaster('INDUSTRY_TYPE', this.industryTypes);
    this.loadStaticMaster('ENTITY_NATURE', this.entityNatures);
    this.loadStaticMaster('CURRENCY', this.currencies);
    this.loadStaticMaster('TIME_ZONE', this.timeZones);
    this.loadStaticMaster('DATE_FORMAT', this.dateFormats);
    this.loadStaticMaster('NUMBER_FORMAT', this.numberFormats);
    this.loadStaticMaster('LANGUAGE', this.languages);
    this.loadStaticMaster('ADDRESS_TYPE', this.addressTypes);
    this.loadStaticMaster('TAX_REGISTRATION_STATUS', this.taxRegistrationStatuses);

    this.form.controls.organizationName.valueChanges.pipe(takeUntilDestroyed()).subscribe((name) => {
      if (!this.organizationCodeTouchedManually) {
        this.form.controls.organizationCode.setValue(suggestOrganizationCode(name), { emitEvent: false });
      }
    });

    this.form.controls.organizationCode.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.organizationCodeTouchedManually = true;
    });

    this.form.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((countryCode) => this.onCountryChange(countryCode));

    this.platformService
      .getMasters('GST_STATE_CODE', undefined, 'IN')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.gstStateCodes.set(masters));

    // A GSTIN's embedded PAN (characters 3-12) must match whatever's entered as the standalone PAN
    // registration - since that PAN can change independently, every GST row needs revalidating
    // whenever any tax registration's value changes, not just its own.
    this.taxRegistrations.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.revalidateDependentTaxControls());

    if (this.route.snapshot.queryParamMap.get('edit') === 'true') {
      this.isEditMode.set(true);
      this.loadingEditDetail.set(true);
      // Kept so tests can await prefill completing deterministically instead of racing microtasks.
      this.editModeReady = this.initializeEditMode();
    }
  }

  private editModeReady?: Promise<void>;

  private async initializeEditMode(): Promise<void> {
    try {
      const [countries, detail] = await Promise.all([
        firstValueFrom(this.platformService.getCountries()),
        firstValueFrom(this.organizationService.getOrganizationForEdit()),
      ]);

      if (!detail) {
        this.serverError.set('No organization was found to edit.');
        return;
      }

      this.editOrganizationId.set(detail.id);
      this.existingLogoPresent.set(detail.hasLogo);
      await this.applyEditDetail(detail, countries);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  // Splits a stored E.164 number (e.g. "+919876500022") back into its dial code and local part
  // for the split dial-code/number fields this form actually edits - the reverse of the
  // concatenation buildRequest() does to produce that stored value.
  private splitMobileNumber(fullNumber: string, countries: Country[]): { dialCode: string; local: string } {
    const candidates = [...new Set(countries.map((country) => country.dialCode))].sort((a, b) => b.length - a.length);
    const match = candidates.find((code) => fullNumber.startsWith(code));
    return match ? { dialCode: match, local: fullNumber.slice(match.length) } : { dialCode: '', local: fullNumber.replace(/^\+/, '') };
  }

  private async applyEditDetail(detail: OrganizationEditDetail, countries: Country[]): Promise<void> {
    // Code was already assigned when the organization was first set up - don't let the
    // name-change auto-suggest handler silently rewrite it as the name field gets patched.
    this.organizationCodeTouchedManually = true;

    const primaryContact = this.splitMobileNumber(detail.mobileNumber, countries);

    this.form.patchValue(
      {
        organizationName: detail.organizationName,
        displayName: detail.displayName ?? '',
        organizationCode: detail.organizationCode,
        organizationTypeId: detail.organizationTypeId,
        industryTypeId: detail.industryTypeId,
        entityNatureId: detail.entityNatureId ?? '',
        businessDescription: detail.businessDescription ?? '',
        website: detail.website ?? '',
        baseCurrencyCode: detail.baseCurrencyCode,
        timezone: detail.timezone,
        dateFormat: detail.dateFormat,
        numberFormat: detail.numberFormat,
        languageCode: detail.languageCode,
        primaryContactPerson: detail.primaryContactPerson,
        businessEmail: detail.businessEmail,
        contactDialCode: primaryContact.dialCode,
        mobileNumberLocal: primaryContact.local,
        alternateContactNumber: detail.alternateContactNumber ?? '',
        organizationStatus: detail.organizationStatus,
      },
      { emitEvent: false },
    );

    // Set last, and with change events on (the default) - this is what actually loads the
    // state/tax-type masters for this country. Safe to fire now: taxRegistrations is still empty,
    // so onCountryChange's "changing country clears tax registrations" confirm prompt never fires.
    this.form.controls.countryCode.setValue(detail.countryCode);

    const taxTypes = await firstValueFrom(this.platformService.getMasters('TAX_TYPE', undefined, detail.countryCode));
    this.availableTaxTypes.set(taxTypes);
    this.clearTaxRegistrations();
    for (const tax of detail.taxRegistrations) {
      const taxType = taxTypes.find((candidate) => candidate.id === tax.taxTypeId);
      if (!taxType) continue;
      const group = this.buildTaxRegistrationGroup(taxType);
      group.patchValue({
        registrationNumber: tax.registrationNumber ?? '',
        registrationStatusId: tax.registrationStatusId,
        effectiveDate: tax.effectiveDate ?? '',
        expiryDate: tax.expiryDate ?? '',
      });
      this.taxRegistrations.push(group);
    }

    this.addresses.clear();
    for (const address of detail.addresses) {
      const group = this.buildAddressGroup();
      group.patchValue({
        addressTypeId: address.addressTypeId,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? '',
        stateId: address.stateId,
        city: address.city,
        postalCode: address.postalCode,
        landmark: address.landmark ?? '',
      });
      this.addresses.push(group);
    }

    for (const contact of detail.additionalContacts) {
      const split = this.splitMobileNumber(contact.mobileNumber, countries);
      const group = this.buildContactGroup();
      group.patchValue({ contactPerson: contact.contactPerson, dialCode: split.dialCode, mobileLocal: split.local, email: contact.email ?? '' });
      this.additionalContacts.push(group);
    }
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((masters) => target.set(masters));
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
      if (!confirmed) {
        return;
      }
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

    const country = this.countries().find((candidate) => candidate.iso2 === countryCode);
    if (country?.defaultCurrencyCode && !this.form.controls.baseCurrencyCode.value) {
      this.form.controls.baseCurrencyCode.setValue(country.defaultCurrencyCode);
    }
    if (country?.defaultTimezone && !this.form.controls.timezone.value) {
      this.form.controls.timezone.setValue(country.defaultTimezone);
    }
  }

  private buildTaxRegistrationGroup(taxType: CommonMaster) {
    const metadata = (taxType.metadata ?? {}) as TaxTypeMetadata;
    const registrationNumberValidators: ValidatorFn[] = [Validators.maxLength(metadata.maxLength ?? 100)];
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
      registrationStatusId: ['', [Validators.required]],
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

  private buildAddressGroup() {
    return this.formBuilder.nonNullable.group({
      addressTypeId: ['', [Validators.required]],
      addressLine1: ['', [Validators.required, Validators.maxLength(150)]],
      addressLine2: ['', [Validators.maxLength(150)]],
      stateId: ['', [Validators.required]],
      city: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(PERSON_NAME_PATTERN)]],
      postalCode: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(12), Validators.pattern(POSTAL_CODE_PATTERN)]],
      landmark: ['', [Validators.maxLength(150)]],
    });
  }

  private buildContactGroup() {
    return this.formBuilder.nonNullable.group({
      contactPerson: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100), Validators.pattern(PERSON_NAME_PATTERN)]],
      dialCode: ['', [Validators.required]],
      mobileLocal: ['', [Validators.required, Validators.pattern(MOBILE_LOCAL_PATTERN)]],
      email: ['', [Validators.email, Validators.maxLength(255)]],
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
    this.additionalContacts.push(this.buildContactGroup());
  }

  protected removeContact(index: number): void {
    this.additionalContacts.removeAt(index);
  }

  protected addressError(index: number, field: string, messages: FieldErrorMessages): string | null {
    return this.fieldError(this.addresses.at(index).get(field), messages);
  }

  protected contactError(index: number, field: string, messages: FieldErrorMessages): string | null {
    return this.fieldError(this.additionalContacts.at(index).get(field), messages);
  }

  private revokeLogoPreview(): void {
    const existing = this.logoPreviewUrl();
    if (existing) {
      URL.revokeObjectURL(existing);
    }
  }

  protected onLogoFileChosen(file: File): void {
    if (!ACCEPTED_LOGO_TYPES.includes(file.type)) {
      this.logoFileError.set('Logo must be a PNG, JPG/JPEG or WEBP image');
      return;
    }

    if (file.size > MAX_LOGO_SIZE_BYTES) {
      this.logoFileError.set('Logo must be at most 5 MB');
      return;
    }

    this.logoFileError.set(null);
    this.revokeLogoPreview();
    this.selectedLogoFile.set(file);
    this.logoPreviewUrl.set(URL.createObjectURL(file));
  }

  protected removeSelectedLogo(): void {
    this.revokeLogoPreview();
    this.selectedLogoFile.set(null);
    this.logoPreviewUrl.set(null);
    this.logoFileError.set(null);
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

  protected organizationNameError(): string | null {
    return this.fieldError(this.form.controls.organizationName, {
      required: 'Organization name is required',
      minlength: 'Organization name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and . , & ' ( ) - are allowed",
    });
  }

  protected displayNameError(): string | null {
    return this.fieldError(this.form.controls.displayName, {
      pattern: "Only letters, numbers, spaces and . , & ' ( ) - are allowed",
    });
  }

  protected organizationCodeError(): string | null {
    return this.fieldError(this.form.controls.organizationCode, {
      required: 'Organization code is required',
      minlength: 'Organization code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers and hyphens are allowed',
    });
  }

  protected organizationTypeError(): string | null {
    return this.fieldError(this.form.controls.organizationTypeId, { required: 'Select an organization type' });
  }

  protected industryTypeError(): string | null {
    return this.fieldError(this.form.controls.industryTypeId, { required: 'Select an industry type' });
  }

  protected websiteError(): string | null {
    return this.fieldError(this.form.controls.website, { pattern: 'Enter a valid URL, e.g. https://example.com' });
  }

  protected countryError(): string | null {
    return this.fieldError(this.form.controls.countryCode, { required: 'Select a country' });
  }

  protected currencyError(): string | null {
    return this.fieldError(this.form.controls.baseCurrencyCode, { required: 'Select a base currency' });
  }

  protected timezoneError(): string | null {
    return this.fieldError(this.form.controls.timezone, { required: 'Select a time zone' });
  }

  protected dateFormatError(): string | null {
    return this.fieldError(this.form.controls.dateFormat, { required: 'Select a date format' });
  }

  protected numberFormatError(): string | null {
    return this.fieldError(this.form.controls.numberFormat, { required: 'Select a number format' });
  }

  protected languageError(): string | null {
    return this.fieldError(this.form.controls.languageCode, { required: 'Select a language' });
  }

  protected primaryContactPersonError(): string | null {
    return this.fieldError(this.form.controls.primaryContactPerson, {
      required: 'Primary contact person is required',
      pattern: 'Only letters, spaces, periods, apostrophes and hyphens are allowed',
    });
  }

  protected businessEmailError(): string | null {
    return this.fieldError(this.form.controls.businessEmail, {
      required: 'Business email is required',
      email: 'Enter a valid email address',
    });
  }

  protected contactDialCodeError(): string | null {
    return this.fieldError(this.form.controls.contactDialCode, { required: 'Select a country code' });
  }

  protected mobileNumberLocalError(): string | null {
    return this.fieldError(this.form.controls.mobileNumberLocal, {
      required: 'Mobile number is required',
      pattern: 'Enter digits only, e.g. 4155551234',
    });
  }

  protected alternateContactNumberError(): string | null {
    return this.fieldError(this.form.controls.alternateContactNumber, { pattern: 'Enter a valid number, e.g. +14155551234' });
  }

  protected async goToOrganizationList(): Promise<void> {
    await this.router.navigate(['/dashboard/organizations']);
  }

  private buildRequest(): UpdateOrganizationRequest {
    const value = this.form.getRawValue();

    const taxRegistrations: CreateTaxRegistrationRequest[] = this.taxRegistrations.controls.map((group) => {
      const taxValue = group.getRawValue();
      return {
        taxTypeId: taxValue.taxTypeId,
        registrationNumber: taxValue.registrationNumber || undefined,
        registrationStatusId: taxValue.registrationStatusId,
        effectiveDate: taxValue.effectiveDate || undefined,
        expiryDate: taxValue.expiryDate || undefined,
      };
    });

    const addresses: CreateAddressRequest[] = this.addresses.controls.map((group) => {
      const addressValue = group.getRawValue();
      return {
        addressTypeId: addressValue.addressTypeId,
        addressLine1: addressValue.addressLine1,
        addressLine2: addressValue.addressLine2 || undefined,
        countryCode: value.countryCode,
        stateId: addressValue.stateId,
        city: addressValue.city,
        postalCode: addressValue.postalCode,
        landmark: addressValue.landmark || undefined,
      };
    });

    const additionalContacts: CreateContactRequest[] = this.additionalContacts.controls.map((group) => {
      const contactValue = group.getRawValue();
      return {
        contactPerson: contactValue.contactPerson,
        email: contactValue.email || undefined,
        mobileNumber: `${contactValue.dialCode}${contactValue.mobileLocal}`,
      };
    });

    return {
      organizationName: value.organizationName,
      displayName: value.displayName || undefined,
      organizationCode: value.organizationCode,
      organizationTypeId: value.organizationTypeId,
      industryTypeId: value.industryTypeId,
      entityNatureId: value.entityNatureId || undefined,
      businessDescription: value.businessDescription || undefined,
      website: value.website || undefined,
      countryCode: value.countryCode,
      baseCurrencyCode: value.baseCurrencyCode,
      timezone: value.timezone,
      dateFormat: value.dateFormat,
      numberFormat: value.numberFormat,
      languageCode: value.languageCode,
      taxRegistrations,
      primaryContactPerson: value.primaryContactPerson,
      businessEmail: value.businessEmail,
      mobileNumber: `${value.contactDialCode}${value.mobileNumberLocal}`,
      alternateContactNumber: value.alternateContactNumber || undefined,
      addresses,
      additionalContacts,
      organizationStatus: this.isEditMode() ? value.organizationStatus : undefined,
    };
  }

  // Maps the backend's nested request-shape field names within each repeated address/contact
  // (e.g. "addresses.0.stateId") back to this row's FormGroup control names.
  private static readonly ADDRESS_FIELD_MAP: Record<string, string> = {
    addressTypeId: 'addressTypeId',
    addressLine1: 'addressLine1',
    addressLine2: 'addressLine2',
    stateId: 'stateId',
    city: 'city',
    postalCode: 'postalCode',
    landmark: 'landmark',
  };

  private static readonly CONTACT_FIELD_MAP: Record<string, string> = {
    contactPerson: 'contactPerson',
    email: 'email',
    mobileNumber: 'mobileLocal',
  };

  private resolveControl(field: string) {
    if (field === 'mobileNumber') return this.form.controls.mobileNumberLocal;

    if (field.startsWith('addresses.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      if (name === 'countryCode') return this.form.controls.countryCode;
      const mapped = OrganizationSetupPage.ADDRESS_FIELD_MAP[name];
      return mapped && index < this.addresses.length ? this.addresses.at(index).get(mapped) : null;
    }

    if (field.startsWith('additionalContacts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = OrganizationSetupPage.CONTACT_FIELD_MAP[name];
      return mapped && index < this.additionalContacts.length ? this.additionalContacts.at(index).get(mapped) : null;
    }

    if (field.startsWith('taxRegistrations.')) {
      return this.taxRegistrations.get(field.slice('taxRegistrations.'.length));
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
      this.taxRegistrations.markAllAsTouched();
      if (this.taxRegistrations.invalid) valid = false;
    }

    if (index === 3) {
      this.additionalContacts.markAllAsTouched();
      if (this.additionalContacts.invalid) valid = false;
    }

    if (index === 4) {
      this.addresses.markAllAsTouched();
      if (this.addresses.invalid) valid = false;
    }

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < this.tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  private firstInvalidTabIndex(): number {
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      const flatInvalid = TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid);
      const arrayInvalid =
        (index === 2 && this.taxRegistrations.invalid) ||
        (index === 3 && this.additionalContacts.invalid) ||
        (index === 4 && this.addresses.invalid);
      if (flatInvalid || arrayInvalid) {
        return index;
      }
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    if (field.startsWith('addresses.')) return 4;
    if (field.startsWith('additionalContacts.')) return 3;
    if (field.startsWith('taxRegistrations.')) return 2;

    const name = field === 'mobileNumber' ? 'mobileNumberLocal' : field;
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(name));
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

  private formIsInvalid(): boolean {
    return this.form.invalid || this.taxRegistrations.invalid || this.addresses.invalid || this.additionalContacts.invalid;
  }

  private markEverythingTouched(): void {
    this.form.markAllAsTouched();
    this.taxRegistrations.markAllAsTouched();
    this.addresses.markAllAsTouched();
    this.additionalContacts.markAllAsTouched();
  }

  // The last tab's button opens this review step instead of submitting directly, so the user
  // confirms what was actually entered before the real API call fires.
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
      organizationName: value.organizationName,
      displayName: value.displayName || null,
      organizationCode: value.organizationCode,
      organizationType: findLabel(this.organizationTypeOptions(), value.organizationTypeId),
      industryType: findLabel(this.industryTypeOptions(), value.industryTypeId),
      country: findLabel(this.countryOptions(), value.countryCode),
      currency: findLabel(this.currencyOptions(), value.baseCurrencyCode),
      primaryContactPerson: value.primaryContactPerson,
      businessEmail: value.businessEmail,
      // Display-only: a space between the dial code and the local number, unlike the concatenated
      // form actually sent to the API (buildRequest()), which the backend's phone regex requires.
      mobileNumber: `${value.contactDialCode} ${value.mobileNumberLocal}`,
      taxRegistrationCount: this.taxRegistrations.length,
      addressCount: this.addresses.length,
      additionalContactCount: this.additionalContacts.length,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.organizationStatus) : null,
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
      const saved = this.isEditMode()
        ? await this.organizationService.updateOrganization(request)
        : await this.organizationService.createOrganization(request);

      let logoWarning = false;
      const logoFile = this.selectedLogoFile();
      if (logoFile) {
        try {
          await this.organizationService.uploadLogo(logoFile);
        } catch {
          logoWarning = true;
        }
      }

      // Stay in the modal with a success view (rather than auto-navigating) so the user picks
      // where to go next.
      this.createdOrganizationName.set(saved.item.displayName || saved.item.organizationName);
      this.saveWarnings.set(saved.warnings);
      this.logoUploadWarning.set(logoWarning);
      this.creationSucceeded.set(true);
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

  protected async goToDashboardAfterCreate(): Promise<void> {
    await this.router.navigate(['/dashboard'], {
      queryParams: { organizationCreated: 'true', ...(this.logoUploadWarning() ? { logoWarning: 'true' } : {}) },
    });
  }

  protected async goToListAfterCreate(): Promise<void> {
    await this.router.navigate(['/dashboard/organizations']);
  }
}
