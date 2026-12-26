import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ValidatorFn } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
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
  BranchEditDetail,
  CreateAddressRequest,
  CreateBankAccountRequest,
  CreateContactRequest,
  CreateTaxRegistrationRequest,
  UpdateBranchRequest,
} from '../../../../shared/models/branch.model';
import type { OrganizationEditDetail, OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import type { FieldErrorMessages } from '../../../../shared/utilities/form-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';
import { checkIndianTaxId, normalizeIndianTaxId } from '../../../../shared/utilities/indian-tax-id.util';

const MOBILE_LOCAL_PATTERN = /^\d{4,14}$/;
const BRANCH_NAME_PATTERN = /^[A-Za-z0-9 .&'/-]+$/;
const BRANCH_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9 -]+$/;
const PERSON_NAME_PATTERN = /^[A-Za-z .'-]+$/;
const LATITUDE_PATTERN = /^-?\d{1,2}(\.\d+)?$|^-?90(\.0+)?$/;
const LONGITUDE_PATTERN = /^-?\d{1,3}(\.\d+)?$/;
const ACCOUNT_NUMBER_PATTERN = /^[A-Za-z0-9]+$/;
const IFSC_PATTERN = /^[A-Z0-9]{11}$/;
const SWIFT_PATTERN = /^[A-Z0-9]{8}([A-Z0-9]{3})?$/;
const MICR_PATTERN = /^\d{9}$/;

// Single-character versions of the whole-string patterns above, for live-filtering each
// keystroke via <app-text-input [charPattern]> so a disallowed character can never be typed
// in the first place, instead of only being flagged by Validators.pattern after the fact.
const BRANCH_NAME_CHAR_PATTERN = /[A-Za-z0-9 .&'/-]/;
const BRANCH_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const POSTAL_CODE_CHAR_PATTERN = /[A-Za-z0-9 -]/;
const PERSON_NAME_CHAR_PATTERN = /[A-Za-z .'-]/;
const LATITUDE_CHAR_PATTERN = /[0-9.-]/;
const LONGITUDE_CHAR_PATTERN = /[0-9.-]/;
const ACCOUNT_NUMBER_CHAR_PATTERN = /[A-Za-z0-9]/;
const IFSC_CHAR_PATTERN = /[A-Z0-9]/;
const SWIFT_CHAR_PATTERN = /[A-Z0-9]/;
const MICR_CHAR_PATTERN = /[0-9]/;
const PHONE_CHAR_PATTERN = /[0-9+]/;

export interface BranchSetupTab {
  label: string;
}

const TABS: BranchSetupTab[] = [
  { label: 'Organization & Entity' },
  { label: 'Basic Information' },
  { label: 'Address & Location' },
  { label: 'Contact Information' },
  { label: 'Tax & Registration' },
  { label: 'Bank Details' },
  { label: 'Additional Information' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab instead
// of the whole form. Address (index 2), Contact (index 3), Tax (index 4) and Bank Details (index
// 5) are validated separately, via their own FormArrays.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'branchEntityTypeId', 'parentBranchId'],
  ['branchName', 'branchCode', 'displayName', 'entityNatureId', 'branchDescription', 'effectiveFrom', 'effectiveTo'],
  ['countryCode'],
  [],
  [],
  [],
  ['isPrimaryBranch', 'branchStatus', 'remarks'],
];

// A fixed system status (a DB check constraint on branches.branch_status), not a common_masters
// list - the same two options the branch list page's own status filter already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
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
  selector: 'app-branch-setup-page',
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
  templateUrl: './branch-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BranchSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  protected readonly fieldError = fieldError;

  protected readonly branchNameCharPattern = BRANCH_NAME_CHAR_PATTERN;
  protected readonly branchCodeCharPattern = BRANCH_CODE_CHAR_PATTERN;
  protected readonly postalCodeCharPattern = POSTAL_CODE_CHAR_PATTERN;
  protected readonly personNameCharPattern = PERSON_NAME_CHAR_PATTERN;
  protected readonly latitudeCharPattern = LATITUDE_CHAR_PATTERN;
  protected readonly longitudeCharPattern = LONGITUDE_CHAR_PATTERN;
  protected readonly accountNumberCharPattern = ACCOUNT_NUMBER_CHAR_PATTERN;
  protected readonly ifscCharPattern = IFSC_CHAR_PATTERN;
  protected readonly swiftCharPattern = SWIFT_CHAR_PATTERN;
  protected readonly micrCharPattern = MICR_CHAR_PATTERN;
  protected readonly phoneCharPattern = PHONE_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    branchEntityTypeId: ['', [Validators.required]],
    parentBranchId: [''],
    branchName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(BRANCH_NAME_PATTERN)]],
    branchCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(BRANCH_CODE_PATTERN)]],
    displayName: ['', [Validators.maxLength(150), Validators.pattern(BRANCH_NAME_PATTERN)]],
    entityNatureId: [''],
    branchDescription: ['', [Validators.maxLength(500)]],
    effectiveFrom: ['', [Validators.required]],
    effectiveTo: [''],
    // A single country shared by every address/tax registration entered for this branch - kept as
    // one top-level field (rather than per-row) so the State and Tax Type choices only need to be
    // loaded once, the same simplification Organization Setup already uses for its own addresses.
    countryCode: ['', [Validators.required]],
    isPrimaryBranch: [false],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new branch is always active); never required since
    // it always carries a default value.
    branchStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly addresses = this.formBuilder.array<ReturnType<typeof this.buildAddressGroup>>([]);
  protected readonly contacts = this.formBuilder.array<ReturnType<typeof this.buildContactGroup>>([]);
  protected readonly taxRegistrations = this.formBuilder.array<ReturnType<typeof this.buildTaxRegistrationGroup>>([]);
  protected readonly bankAccounts = this.formBuilder.array<ReturnType<typeof this.buildBankAccountGroup>>([]);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branchEntityTypes = signal<CommonMaster[]>([]);
  protected readonly entityNatures = signal<CommonMaster[]>([]);
  protected readonly countries = signal<Country[]>([]);
  protected readonly states = signal<CommonMaster[]>([]);
  protected readonly availableTaxTypes = signal<CommonMaster[]>([]);
  // Official GST jurisdiction codes, used only to validate a GSTIN's own leading 2 digits - loaded
  // once, independent of the selected country, since it's an India-specific check gated by the
  // selected tax type (IN-GST) rather than by the address country.
  protected readonly gstStateCodes = signal<CommonMaster[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);
  protected readonly accountTypes = signal<CommonMaster[]>([]);
  protected readonly accountPurposes = signal<CommonMaster[]>([]);
  protected readonly parentBranchOptions = signal<{ id: string; branchName: string; branchCode: string }[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchEntityTypeOptions = computed(() => toSelectOptions(this.branchEntityTypes()));
  protected readonly entityNatureOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toSelectOptions(this.entityNatures())]);
  protected readonly gstStateCodeSet = computed(() => new Set(this.gstStateCodes().map((master) => master.masterCode)));
  protected readonly parentBranchSelectOptions = computed<SelectOption[]>(() =>
    this.parentBranchOptions().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly countryOptions = computed<SelectOption[]>(() => this.countries().map((country) => ({ value: country.iso2, label: country.name })));
  protected readonly dialCodeOptions = computed<SelectOption[]>(() =>
    this.countries().map((country) => ({ value: country.dialCode, label: `${country.name} (${country.dialCode})` })),
  );
  protected readonly stateOptions = computed(() => toSelectOptions(this.states()));
  protected readonly currencyOptions = computed(() => toCodeSelectOptions(this.currencies()));
  protected readonly accountTypeOptions = computed(() => toSelectOptions(this.accountTypes()));
  protected readonly accountPurposeOptions = computed(() => toSelectOptions(this.accountPurposes()));
  protected readonly statusOptions = STATUS_OPTIONS;

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected selectedOrganizationType(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationTypeName ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedBranchName = signal<string | null>(null);
  // Non-blocking notes the backend returned after a successful save (e.g. a PAN holder category
  // that doesn't match the declared Nature of Entity) - never block the save itself.
  protected readonly saveWarnings = signal<string[]>([]);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editBranchId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Branch'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Branch Updated' : 'Branch Created';
    return this.isEditMode() ? 'Confirm Branch Changes' : 'Confirm Branch Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the branch is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  // "Same as Organization" checkboxes on the Address, Contact and Tax tabs - a one-shot copy
  // action (checking fills the fields now), not a live binding, so the user can still edit
  // afterwards. Branch Name/Code and the rest of Basic Information always stay branch-specific.
  protected readonly copyAddressFromOrganization = signal(false);
  protected readonly copyContactFromOrganization = signal(false);
  protected readonly copyTaxFromOrganization = signal(false);
  protected readonly copyFromOrganizationError = signal<string | null>(null);
  protected readonly copyingField = signal<'address' | 'contact' | 'tax' | null>(null);

  private organizationDetailForCopy: OrganizationEditDetail | null = null;

  private editModeReady?: Promise<void>;

  constructor() {
    this.addresses.push(this.buildAddressGroup());
    this.contacts.push(this.buildContactGroup());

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

    this.loadStaticMaster('BRANCH_ENTITY_TYPE', this.branchEntityTypes);
    this.loadStaticMaster('ENTITY_NATURE', this.entityNatures);
    this.loadStaticMaster('CURRENCY', this.currencies);
    this.loadStaticMaster('ACCOUNT_TYPE', this.accountTypes);
    this.loadStaticMaster('ACCOUNT_PURPOSE', this.accountPurposes);

    this.platformService
      .getMasters('GST_STATE_CODE', undefined, 'IN')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.gstStateCodes.set(masters));

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((countryCode) => this.onCountryChange(countryCode));
    // A GSTIN's embedded PAN (characters 3-12) must match whatever's entered as the standalone PAN
    // registration - since that PAN can change independently, every GST row needs revalidating
    // whenever any tax registration's value changes, not just its own.
    this.taxRegistrations.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.revalidateDependentTaxControls());

    const routeBranchId = this.route.snapshot.paramMap.get('branchId');
    if (routeBranchId) {
      this.isEditMode.set(true);
      this.editBranchId.set(routeBranchId);
      this.loadingEditDetail.set(true);
      // Kept so tests can await prefill completing deterministically instead of racing microtasks.
      this.editModeReady = this.initializeEditMode(routeBranchId);
    }
  }

  private async initializeEditMode(branchId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.branchService.getBranchForEdit(branchId));
      if (!detail) {
        this.serverError.set('No branch was found to edit.');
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

  // The organization dropdown only ever has one real option today (a user belongs to a single
  // organization) - getOrganizationForEdit() fetches that same "current" organization regardless
  // of organizationId, which is why it's safe to cache a single copy for the lifetime of this form.
  private async loadOrganizationDetailForCopy(): Promise<OrganizationEditDetail | null> {
    if (this.organizationDetailForCopy) return this.organizationDetailForCopy;
    const detail = await firstValueFrom(this.organizationService.getOrganizationForEdit());
    this.organizationDetailForCopy = detail;
    return detail;
  }

  // The checkbox's (change) event only marks this OnPush component dirty for the one tick right
  // after the event fires synchronously - the form-control updates that happen once the awaited
  // organization detail actually arrives (a later, separate microtask) need the view refreshed
  // explicitly, or the already-correct values sit in the form invisibly until some unrelated
  // signal write (e.g. switching tabs) forces a re-render. detectChanges() (not markForCheck())
  // is used deliberately: this app has no zone.js polyfill and never opts into
  // provideZonelessChangeDetection() either, so there is nothing that reliably schedules a tick
  // on its own after an awaited HTTP call resolves - detectChanges() renders immediately instead
  // of relying on any external scheduler to notice the dirty flag.
  protected async onCopyAddressToggled(checked: boolean): Promise<void> {
    this.copyAddressFromOrganization.set(checked);
    if (!checked) return;

    this.copyFromOrganizationError.set(null);
    this.copyingField.set('address');
    this.changeDetectorRef.detectChanges();

    try {
      const organization = await this.loadOrganizationDetailForCopy();
      if (!organization || organization.addresses.length === 0) {
        this.copyFromOrganizationError.set("This organization doesn't have a saved address to copy yet.");
        this.copyAddressFromOrganization.set(false);
        return;
      }

      // Setting countryCode (with the default emitEvent) runs onCountryChange, which loads that
      // country's states/tax types and resets every address row's stateId - so the copied
      // addresses' own stateId values must be re-applied afterwards, not before.
      this.form.controls.countryCode.setValue(organization.countryCode);

      this.addresses.clear();
      for (const address of organization.addresses) {
        const group = this.buildAddressGroup();
        group.patchValue({
          addressLine1: address.addressLine1,
          addressLine2: address.addressLine2 ?? '',
          city: address.city,
          postalCode: address.postalCode,
        });
        group.controls.stateId.setValue(address.stateId, { emitEvent: false });
        this.addresses.push(group);
      }
    } catch (error) {
      this.copyFromOrganizationError.set(extractApiError(error as HttpErrorResponse).message);
      this.copyAddressFromOrganization.set(false);
    } finally {
      this.copyingField.set(null);
      this.changeDetectorRef.detectChanges();
    }
  }

  protected async onCopyContactToggled(checked: boolean): Promise<void> {
    this.copyContactFromOrganization.set(checked);
    if (!checked) return;

    this.copyFromOrganizationError.set(null);
    this.copyingField.set('contact');
    this.changeDetectorRef.detectChanges();

    try {
      const organization = await this.loadOrganizationDetailForCopy();
      if (!organization) {
        this.copyFromOrganizationError.set("This organization's contact details could not be loaded.");
        this.copyContactFromOrganization.set(false);
        return;
      }

      const primaryMobile = this.splitMobileNumber(organization.mobileNumber);
      this.contacts.clear();

      const primaryGroup = this.buildContactGroup();
      primaryGroup.patchValue({
        contactPerson: organization.primaryContactPerson,
        dialCode: primaryMobile.dialCode,
        mobileNumberLocal: primaryMobile.local,
        email: organization.businessEmail,
        alternateMobileNumber: organization.alternateContactNumber ?? '',
      });
      this.contacts.push(primaryGroup);

      for (const contact of organization.additionalContacts) {
        const mobile = this.splitMobileNumber(contact.mobileNumber);
        const group = this.buildContactGroup();
        group.patchValue({
          contactPerson: contact.contactPerson,
          dialCode: mobile.dialCode,
          mobileNumberLocal: mobile.local,
          email: contact.email ?? '',
        });
        this.contacts.push(group);
      }
    } catch (error) {
      this.copyFromOrganizationError.set(extractApiError(error as HttpErrorResponse).message);
      this.copyContactFromOrganization.set(false);
    } finally {
      this.copyingField.set(null);
      this.changeDetectorRef.detectChanges();
    }
  }

  protected async onCopyTaxToggled(checked: boolean): Promise<void> {
    this.copyTaxFromOrganization.set(checked);
    if (!checked) return;

    this.copyFromOrganizationError.set(null);
    this.copyingField.set('tax');
    this.changeDetectorRef.detectChanges();

    try {
      const organization = await this.loadOrganizationDetailForCopy();
      if (!organization || organization.taxRegistrations.length === 0) {
        this.copyFromOrganizationError.set("This organization doesn't have a saved tax registration to copy yet.");
        this.copyTaxFromOrganization.set(false);
        return;
      }

      if (this.form.controls.countryCode.value !== organization.countryCode) {
        this.form.controls.countryCode.setValue(organization.countryCode);
      }

      const taxTypes = await firstValueFrom(this.platformService.getMasters('TAX_TYPE', undefined, organization.countryCode));
      this.availableTaxTypes.set(taxTypes);
      this.clearTaxRegistrations();

      for (const tax of organization.taxRegistrations) {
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
    } catch (error) {
      this.copyFromOrganizationError.set(extractApiError(error as HttpErrorResponse).message);
      this.copyTaxFromOrganization.set(false);
    } finally {
      this.copyingField.set(null);
      this.changeDetectorRef.detectChanges();
    }
  }

  private async applyEditDetail(detail: BranchEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        branchEntityTypeId: detail.branchEntityTypeId,
        parentBranchId: detail.parentBranchId ?? '',
        branchName: detail.branchName,
        branchCode: detail.branchCode,
        displayName: detail.displayName ?? '',
        entityNatureId: detail.entityNatureId ?? '',
        branchDescription: detail.branchDescription ?? '',
        effectiveFrom: detail.effectiveFrom,
        effectiveTo: detail.effectiveTo ?? '',
        isPrimaryBranch: detail.isPrimaryBranch,
        remarks: detail.remarks ?? '',
        branchStatus: detail.branchStatus,
      },
      { emitEvent: false },
    );

    await this.loadOrganizationDependents(detail.organizationId, detail.id);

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
        postalCode: address.postalCode,
        latitude: address.latitude !== undefined && address.latitude !== null ? String(address.latitude) : '',
        longitude: address.longitude !== undefined && address.longitude !== null ? String(address.longitude) : '',
      });
      group.controls.stateId.setValue(address.stateId, { emitEvent: false });
      this.addresses.push(group);
    }

    this.contacts.clear();
    for (const contact of detail.contacts) {
      const mobile = this.splitMobileNumber(contact.mobileNumber);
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

  private async loadOrganizationDependents(organizationId: string, excludeBranchId?: string): Promise<void> {
    if (!organizationId) {
      this.parentBranchOptions.set([]);
      return;
    }
    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organizationId, excludeBranchId));
    this.parentBranchOptions.set(branches);
  }

  private onOrganizationChange(organizationId: string): void {
    const previousParent = this.form.controls.parentBranchId.value;
    if (previousParent) {
      this.form.controls.parentBranchId.setValue('', { emitEvent: false });
    }
    void this.loadOrganizationDependents(organizationId, this.editBranchId() ?? undefined);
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
      postalCode: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20), Validators.pattern(POSTAL_CODE_PATTERN)]],
      latitude: ['', [Validators.pattern(LATITUDE_PATTERN), Validators.min(-90), Validators.max(90)]],
      longitude: ['', [Validators.pattern(LONGITUDE_PATTERN), Validators.min(-180), Validators.max(180)]],
    });
  }

  private buildContactGroup() {
    return this.formBuilder.nonNullable.group({
      contactPerson: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(PERSON_NAME_PATTERN)]],
      designation: ['', [Validators.maxLength(100)]],
      dialCode: ['', [Validators.required]],
      mobileNumberLocal: ['', [Validators.required, Validators.pattern(MOBILE_LOCAL_PATTERN)]],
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
    if (this.contacts.length > 1) {
      this.contacts.removeAt(index);
    }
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

  protected branchEntityTypeIdError(): string | null {
    return this.fieldError(this.form.controls.branchEntityTypeId, { required: 'Please select a branch entity type' });
  }

  protected branchNameError(): string | null {
    return this.fieldError(this.form.controls.branchName, {
      required: 'Branch name is required',
      minlength: 'Branch name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and & . - ' / are allowed",
    });
  }

  protected branchCodeError(): string | null {
    return this.fieldError(this.form.controls.branchCode, {
      required: 'Branch code is required',
      minlength: 'Branch code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected displayNameError(): string | null {
    return this.fieldError(this.form.controls.displayName, { pattern: "Only letters, numbers, spaces and & . - ' / are allowed" });
  }

  protected effectiveFromError(): string | null {
    return this.fieldError(this.form.controls.effectiveFrom, { required: 'Effective From date is required' });
  }

  protected effectiveToError(): string | null {
    const control = this.form.controls.effectiveTo;
    if (!control.touched && !control.dirty) return null;
    const from = this.form.controls.effectiveFrom.value;
    const to = control.value;
    if (from && to && to <= from) return 'Effective To must be later than Effective From';
    return null;
  }

  protected countryCodeError(): string | null {
    return this.fieldError(this.form.controls.countryCode, { required: 'Please select a country' });
  }

  protected async goToBranchList(): Promise<void> {
    await this.router.navigate(['/dashboard/branches']);
  }

  private buildRequest(): UpdateBranchRequest {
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
        postalCode: addressValue.postalCode,
        latitude: addressValue.latitude ? Number(addressValue.latitude) : undefined,
        longitude: addressValue.longitude ? Number(addressValue.longitude) : undefined,
      };
    });

    const contacts: CreateContactRequest[] = this.contacts.controls.map((group) => {
      const contactValue = group.getRawValue();
      return {
        contactPerson: contactValue.contactPerson,
        designation: contactValue.designation || undefined,
        mobileNumber: `${contactValue.dialCode}${contactValue.mobileNumberLocal}`,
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
      branchEntityTypeId: value.branchEntityTypeId,
      entityNatureId: value.entityNatureId || undefined,
      parentBranchId: value.parentBranchId || undefined,
      branchName: value.branchName,
      branchCode: value.branchCode,
      displayName: value.displayName || undefined,
      branchDescription: value.branchDescription || undefined,
      effectiveFrom: value.effectiveFrom,
      effectiveTo: value.effectiveTo || undefined,
      addresses,
      contacts,
      taxRegistrations,
      isPrimaryBranch: value.isPrimaryBranch,
      remarks: value.remarks || undefined,
      bankAccounts,
      branchStatus: this.isEditMode() ? value.branchStatus : undefined,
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
    latitude: 'latitude',
    longitude: 'longitude',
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
      const mapped = BranchSetupPage.ADDRESS_FIELD_MAP[name];
      return mapped && index < this.addresses.length ? this.addresses.at(index).get(mapped) : null;
    }

    if (field.startsWith('contacts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = BranchSetupPage.CONTACT_FIELD_MAP[name];
      return mapped && index < this.contacts.length ? this.contacts.at(index).get(mapped) : null;
    }

    if (field.startsWith('taxRegistrations.')) {
      return this.taxRegistrations.get(field.slice('taxRegistrations.'.length));
    }

    if (field.startsWith('bankAccounts.')) {
      const [, indexText, name] = field.split('.');
      const index = Number(indexText);
      const mapped = BranchSetupPage.BANK_FIELD_MAP[name];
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

  private firstInvalidTabIndex(): number {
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

  private formIsInvalid(): boolean {
    return this.form.invalid || this.addresses.invalid || this.contacts.invalid || this.taxRegistrations.invalid || this.bankAccounts.invalid;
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
    const primaryContact = this.contacts.at(0)?.getRawValue();

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branchEntityType: findLabel(this.branchEntityTypeOptions(), value.branchEntityTypeId),
      branchName: value.branchName,
      displayName: value.displayName || null,
      branchCode: value.branchCode,
      effectiveFrom: value.effectiveFrom,
      address: primaryAddress ? `${primaryAddress.addressLine1}, ${primaryAddress.city}` : '',
      country: findLabel(this.countryOptions(), value.countryCode),
      addressCount: this.addresses.length,
      contactPerson: primaryContact?.contactPerson ?? '',
      mobileNumber: primaryContact ? `${primaryContact.dialCode} ${primaryContact.mobileNumberLocal}` : '',
      contactCount: this.contacts.length,
      taxRegistrationCount: this.taxRegistrations.length,
      isPrimaryBranch: value.isPrimaryBranch,
      bankAccountCount: this.bankAccounts.length,
      status: this.isEditMode() ? findLabel(this.statusOptions, value.branchStatus) : null,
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
      const branchId = this.editBranchId();
      const saved = this.isEditMode() && branchId
        ? await this.branchService.updateBranch(branchId, request)
        : await this.branchService.createBranch(request);

      this.savedBranchName.set(saved.item.displayName || saved.item.branchName);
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
    await this.router.navigate(['/dashboard/branches']);
  }
}
