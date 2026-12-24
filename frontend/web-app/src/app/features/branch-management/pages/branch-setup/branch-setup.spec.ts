import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import type { BranchEditDetail } from '../../../../shared/models/branch.model';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type { OrganizationEditDetail, OrganizationListItem } from '../../../../shared/models/organization.model';
import { BranchSetupPage } from './branch-setup';

const TEST_COUNTRY: Country = {
  id: 'country-in',
  iso2: 'IN',
  name: 'India',
  dialCode: '+91',
  defaultCurrencyCode: 'INR',
  defaultTimezone: 'Asia/Kolkata',
};

const TEST_ORGANIZATION: OrganizationListItem = {
  id: 'org-1',
  organizationCode: 'RSC-001',
  organizationName: 'Rock Solid Crushers Pvt Ltd',
  displayName: null,
  organizationTypeName: 'Private Limited',
  industryTypeName: 'Crusher',
  countryName: 'India',
  businessEmail: 'contact@example.com',
  mobileNumber: '+919876500022',
  organizationStatus: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  hasLogo: false,
  businessDescription: null,
  website: null,
  primaryContactPerson: 'Ashok Kumar',
  city: 'Chennai',
  stateName: 'Tamil Nadu',
};

function master(masterType: string, masterCode: string, overrides: Partial<CommonMaster> = {}): CommonMaster {
  return {
    id: `${masterType}-${masterCode}`,
    masterType,
    masterCode,
    masterName: masterCode,
    description: null,
    parentId: null,
    countryCode: null,
    displayOrder: 0,
    isDefault: false,
    metadata: null,
    ...overrides,
  };
}

const MASTERS_BY_TYPE: Record<string, CommonMaster[]> = {
  BRANCH_ENTITY_TYPE: [master('BRANCH_ENTITY_TYPE', 'HEAD_OFFICE', { masterName: 'Head Office' })],
  ACCOUNT_TYPE: [master('ACCOUNT_TYPE', 'SAVINGS', { masterName: 'Savings' })],
  ACCOUNT_PURPOSE: [master('ACCOUNT_PURPOSE', 'GENERAL', { masterName: 'General Operations' })],
  CURRENCY: [master('CURRENCY', 'INR', { masterName: 'Indian Rupee' })],
  STATE: [master('STATE', 'IN-TN', { masterName: 'Tamil Nadu', countryCode: 'IN' })],
  TAX_TYPE: [
    master('TAX_TYPE', 'IN-GST', {
      masterName: 'Goods and Services Tax',
      countryCode: 'IN',
      metadata: { fieldLabel: 'GSTIN', minLength: 15, maxLength: 15, registrationRequired: true, expiryDateApplicable: false },
    }),
  ],
};

describe('BranchSetupPage', () => {
  async function setup(
    createBranchImpl?: () => Promise<unknown>,
    options?: {
      branchIdParam?: string;
      getBranchForEdit?: () => unknown;
      updateBranch?: () => Promise<unknown>;
      listParentBranchOptions?: () => unknown;
      getOrganizationForEdit?: () => unknown;
    },
  ) {
    const createBranch = vi.fn(createBranchImpl ?? (() => Promise.resolve({ item: { branchName: 'Head Office Branch', displayName: null }, warnings: [] })));
    const updateBranch = vi.fn(
      options?.updateBranch ?? (() => Promise.resolve({ item: { branchName: 'Head Office Branch', displayName: null }, warnings: [] })),
    );
    const updateBranchStatus = vi.fn(() => Promise.resolve({}));
    const getBranchForEdit = vi.fn(options?.getBranchForEdit ?? (() => of(null)));
    const getBranchForView = vi.fn(() => of(null));
    const listBranches = vi.fn(() => of({ items: [], totalCount: 0 }));
    const getSummaryCounts = vi.fn(() => of({ total: 0, active: 0, inactive: 0 }));
    const listParentBranchOptions = vi.fn(options?.listParentBranchOptions ?? (() => of([])));
    const getOrganizationForEdit = vi.fn(options?.getOrganizationForEdit ?? (() => of(null)));

    await TestBed.configureTestingModule({
      imports: [BranchSetupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(options?.branchIdParam ? { branchId: options.branchIdParam } : {}) } },
        },
        {
          provide: PlatformService,
          useValue: {
            getCountries: () => of([TEST_COUNTRY]),
            getMasters: (masterType: string) => of(MASTERS_BY_TYPE[masterType] ?? []),
          },
        },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([TEST_ORGANIZATION]), getOrganizationForEdit } },
        {
          provide: BranchService,
          useValue: { createBranch, updateBranch, updateBranchStatus, getBranchForEdit, getBranchForView, listBranches, getSummaryCounts, listParentBranchOptions },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(BranchSetupPage);
    fixture.detectChanges();
    return { fixture, createBranch, updateBranch, getBranchForEdit, listParentBranchOptions, getOrganizationForEdit };
  }

  function fillValidForm(page: BranchSetupPage) {
    page['form'].setValue({
      organizationId: 'org-1',
      branchEntityTypeId: 'BRANCH_ENTITY_TYPE-HEAD_OFFICE',
      parentBranchId: '',
      branchName: 'Head Office Branch',
      branchCode: 'HO-001',
      displayName: '',
      entityNatureId: '',
      branchDescription: '',
      effectiveFrom: '2026-01-01',
      effectiveTo: '',
      countryCode: 'IN',
      isPrimaryBranch: false,
      remarks: '',
      branchStatus: 'active',
    });

    page['addresses'].at(0).setValue({
      addressLine1: 'Plot 1, Industrial Area',
      addressLine2: '',
      stateId: 'STATE-IN-TN',
      district: '',
      city: 'Chennai',
      postalCode: '600001',
      latitude: '',
      longitude: '',
    });

    page['contacts'].at(0).setValue({
      contactPerson: 'Ashok Kumar',
      designation: '',
      dialCode: '+91',
      mobileNumberLocal: '9876500022',
      alternateMobileNumber: '',
      email: '',
      landlineNumber: '',
    });
  }

  function fillValidBankAccount(page: BranchSetupPage) {
    page['addBankAccount']();
    page['bankAccounts'].at(0).setValue({
      bankName: 'State Bank',
      bankBranchName: 'Chennai Main',
      accountHolderName: 'Head Office Branch',
      accountNumber: '1234567890',
      confirmAccountNumber: '1234567890',
      accountTypeId: 'ACCOUNT_TYPE-SAVINGS',
      ifscCode: '',
      swiftCode: '',
      micrCode: '',
      bankAddress: '',
      countryCode: 'IN',
      currencyCode: 'INR',
      accountPurposeId: 'ACCOUNT_PURPOSE-GENERAL',
      isPrimaryAccount: true,
      remarks: '',
    });
  }

  it('blocks submission and marks fields touched when the form is invalid', async () => {
    const { fixture, createBranch } = await setup();

    await fixture.componentInstance['onSubmit']();

    expect(createBranch).not.toHaveBeenCalled();
    expect(fixture.componentInstance['form'].controls.branchName.touched).toBe(true);
  });

  it('jumps to the first invalid tab and focuses it when submission is blocked', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);
    page['activeTabIndex'].set(6);
    page['contacts'].at(0).controls.contactPerson.setValue('');

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(3);
  });

  it('blocks "Next" when the current tab has invalid fields, without touching other tabs', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goNext']();

    expect(page['activeTabIndex']()).toBe(0);
    expect(page['form'].controls.organizationId.touched).toBe(true);
    expect(page['contacts'].at(0).controls.contactPerson.touched).toBe(false);
  });

  it('advances to the next tab once the current tab is valid, and "Back" returns to the previous one', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    page['goNext']();
    expect(page['activeTabIndex']()).toBe(1);

    page['goBack']();
    expect(page['activeTabIndex']()).toBe(0);
  });

  it('lets a tab be opened directly by clicking its header', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goToTab'](6);

    expect(page['activeTabIndex']()).toBe(6);
    expect(page['isLastTab']()).toBe(true);
  });

  it('loads parent branch options when an organization is selected', async () => {
    const parentOption = { id: 'branch-9', branchName: 'Existing Branch', branchCode: 'EX-001' };
    const { fixture, listParentBranchOptions } = await setup(undefined, { listParentBranchOptions: () => of([parentOption]) });
    const page = fixture.componentInstance;

    page['form'].controls.organizationId.setValue('org-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(listParentBranchOptions).toHaveBeenCalledWith('org-1', undefined);
    expect(page['parentBranchOptions']()).toEqual([parentOption]);
  });

  it('loads states and tax types when a country is selected', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    await Promise.resolve();

    expect(page['states']().map((s) => s.masterCode)).toContain('IN-TN');
    expect(page['availableTaxTypes']().map((t) => t.masterCode)).toContain('IN-GST');
  });

  it('adds and removes a bank account row, enforcing the account-number confirmation match', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['bankAccounts'].length).toBe(0);

    page['addBankAccount']();
    expect(page['bankAccounts'].length).toBe(1);

    const group = page['bankAccounts'].at(0);
    group.controls.accountNumber.setValue('1111');
    group.controls.confirmAccountNumber.setValue('2222');
    group.controls.confirmAccountNumber.markAsTouched();

    expect(group.hasError('mismatch')).toBe(true);
    expect(page['confirmAccountNumberError'](0)).toBe('Account Number and Confirm Account Number do not match');

    page['removeBankAccount'](0);
    expect(page['bankAccounts'].length).toBe(0);
  });

  it('submits a combined E.164 mobile number, including any added bank account, and shows the success state', async () => {
    const { fixture, createBranch } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);
    fillValidBankAccount(page);

    await page['onSubmit']();

    expect(createBranch).toHaveBeenCalledWith(
      expect.objectContaining({
        contacts: [expect.objectContaining({ mobileNumber: '+919876500022' })],
        bankAccounts: [expect.objectContaining({ accountNumber: '1234567890', confirmAccountNumber: '1234567890' })],
      }),
    );
    expect(page['savedSuccessfully']()).toBe(true);
  });

  it('never sends a branchStatus when creating a new branch', async () => {
    const { fixture, createBranch } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    await page['onSubmit']();

    expect(createBranch).toHaveBeenCalledWith(expect.objectContaining({ branchStatus: undefined }));
  });

  it('opens the confirmation modal only once the form is valid, and submits from it', async () => {
    const { fixture, createBranch } = await setup();
    const page = fixture.componentInstance;

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(false);
    expect(createBranch).not.toHaveBeenCalled();

    fillValidForm(page);

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['confirmationSummary']().branchName).toBe('Head Office Branch');
    expect(page['confirmationSummary']().mobileNumber).toBe('+91 9876500022');

    await page['confirmAndSubmit']();

    expect(page['confirmationOpen']()).toBe(true);
    expect(page['savedSuccessfully']()).toBe(true);
    expect(createBranch).toHaveBeenCalledWith(expect.objectContaining({ branchCode: 'HO-001' }));
  });

  it('navigates to the dashboard or the branch list once the user picks, after a successful save', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['goToDashboardAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);

    await page['goToListAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches']);
  });

  it('navigates to the branch list when the back button is used', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToBranchList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches']);
  });

  describe('"Same as Organization" copy checkboxes', () => {
    const ORGANIZATION_DETAIL: OrganizationEditDetail = {
      id: 'org-1',
      organizationName: 'Rock Solid Crushers Pvt Ltd',
      organizationCode: 'RSC-001',
      organizationTypeId: 'ORGANIZATION_TYPE-PRIVATE_LIMITED',
      industryTypeId: 'INDUSTRY_TYPE-CRUSHER',
      countryCode: 'IN',
      baseCurrencyCode: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD-MM-YYYY',
      numberFormat: 'EN_IN',
      languageCode: 'en',
      taxRegistrations: [{ taxTypeId: 'TAX_TYPE-IN-GST', registrationNumber: '29ABCDE1234F1Z5', registrationStatusId: 'REGISTERED', effectiveDate: '2026-01-01' }],
      primaryContactPerson: 'Priya Singh',
      businessEmail: 'org-contact@example.com',
      mobileNumber: '+919876500099',
      addresses: [
        { addressTypeId: 'ADDRESS_TYPE-REGISTERED_OFFICE', addressLine1: 'Plot 12, Industrial Estate', countryCode: 'IN', stateId: 'STATE-IN-TN', city: 'Chennai', postalCode: '600001' },
      ],
      additionalContacts: [],
      hasLogo: false,
      organizationStatus: 'active',
    };

    it('copies the organization\'s address, including its country and state', async () => {
      const { fixture, getOrganizationForEdit } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      await page['onCopyAddressToggled'](true);

      expect(getOrganizationForEdit).toHaveBeenCalledTimes(1);
      expect(page['form'].controls.countryCode.value).toBe('IN');
      expect(page['addresses'].length).toBe(1);
      expect(page['addresses'].at(0).controls.addressLine1.value).toBe('Plot 12, Industrial Estate');
      expect(page['addresses'].at(0).controls.city.value).toBe('Chennai');
      expect(page['addresses'].at(0).controls.postalCode.value).toBe('600001');
      expect(page['addresses'].at(0).controls.stateId.value).toBe('STATE-IN-TN');
      expect(page['copyAddressFromOrganization']()).toBe(true);
    });

    it('copies the organization\'s contact, splitting its mobile number into dial code and local number', async () => {
      const { fixture } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      await page['onCopyContactToggled'](true);

      expect(page['contacts'].length).toBe(1);
      expect(page['contacts'].at(0).controls.contactPerson.value).toBe('Priya Singh');
      expect(page['contacts'].at(0).controls.dialCode.value).toBe('+91');
      expect(page['contacts'].at(0).controls.mobileNumberLocal.value).toBe('9876500099');
      expect(page['contacts'].at(0).controls.email.value).toBe('org-contact@example.com');
    });

    it('copies the organization\'s tax registration, aligning the country along the way if needed', async () => {
      const { fixture } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      await page['onCopyTaxToggled'](true);

      expect(page['form'].controls.countryCode.value).toBe('IN');
      expect(page['taxRegistrations'].length).toBe(1);
      expect(page['taxRegistrations'].at(0).controls.taxTypeId.value).toBe('TAX_TYPE-IN-GST');
      expect(page['taxRegistrations'].at(0).controls.registrationNumber.value).toBe('29ABCDE1234F1Z5');
      expect(page['taxRegistrations'].at(0).controls.effectiveDate.value).toBe('2026-01-01');
    });

    it('fetches the organization detail only once across all three copy checkboxes', async () => {
      const { fixture, getOrganizationForEdit } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      await page['onCopyAddressToggled'](true);
      await page['onCopyContactToggled'](true);
      await page['onCopyTaxToggled'](true);

      expect(getOrganizationForEdit).toHaveBeenCalledTimes(1);
    });

    it('shows an error and leaves the checkbox unchecked when the organization has no saved address to copy', async () => {
      const { fixture } = await setup(undefined, { getOrganizationForEdit: () => of({ ...ORGANIZATION_DETAIL, addresses: [] }) });
      const page = fixture.componentInstance;

      await page['onCopyAddressToggled'](true);

      expect(page['copyAddressFromOrganization']()).toBe(false);
      expect(page['copyFromOrganizationError']()).toBeTruthy();
    });

    it('does nothing when the checkbox is unchecked', async () => {
      const { fixture, getOrganizationForEdit } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      await page['onCopyAddressToggled'](false);

      expect(getOrganizationForEdit).not.toHaveBeenCalled();
      expect(page['copyAddressFromOrganization']()).toBe(false);
    });

    it('marks the field as copying while the organization detail is being fetched, and clears it once it resolves', async () => {
      const { fixture } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;

      const pending = page['onCopyAddressToggled'](true);
      expect(page['copyingField']()).toBe('address');

      await pending;
      expect(page['copyingField']()).toBe(null);
    });

    it('actually renders the copied value into the address input, not just the form model', async () => {
      const { fixture } = await setup(undefined, { getOrganizationForEdit: () => of(ORGANIZATION_DETAIL) });
      const page = fixture.componentInstance;
      page['activeTabIndex'].set(2);
      fixture.detectChanges();

      await page['onCopyAddressToggled'](true);
      fixture.detectChanges();

      const addressInput: HTMLInputElement | null = fixture.nativeElement.querySelector('app-text-input[formcontrolname="addressLine1"] input');
      expect(addressInput?.value).toBe('Plot 12, Industrial Estate');
    });

    it('shows an error, unchecks the box and clears the loader when fetching the organization detail fails, instead of failing silently', async () => {
      const { fixture } = await setup(undefined, {
        getOrganizationForEdit: () =>
          throwError(() => new HttpErrorResponse({ status: 500, error: { success: false, message: 'Something went wrong' } })),
      });
      const page = fixture.componentInstance;

      await page['onCopyAddressToggled'](true);

      expect(page['copyAddressFromOrganization']()).toBe(false);
      expect(page['copyingField']()).toBe(null);
      expect(page['copyFromOrganizationError']()).toBeTruthy();
    });
  });

  it('maps a server-side bank account field error onto the Bank Details tab and the right control', async () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: { success: false, message: 'Invalid request', errors: [{ field: 'bankAccounts.0.accountTypeId', message: 'Invalid account type' }] },
    });
    const { fixture, createBranch } = await setup();
    createBranch.mockRejectedValueOnce(errorResponse);

    const page = fixture.componentInstance;
    fillValidForm(page);
    fillValidBankAccount(page);
    page['activeTabIndex'].set(0);

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(5);
    const accountTypeControl = page['bankAccounts'].at(0).controls.accountTypeId;
    expect(accountTypeControl.hasError('server')).toBe(true);
    expect(accountTypeControl.getError('server')).toBe('Invalid account type');
  });

  describe('edit mode (/:branchId/edit)', () => {
    const EDIT_DETAIL: BranchEditDetail = {
      id: 'branch-1',
      organizationId: 'org-1',
      branchEntityTypeId: 'BRANCH_ENTITY_TYPE-HEAD_OFFICE',
      branchName: 'Head Office Branch',
      branchCode: 'HO-001',
      effectiveFrom: '2026-01-01',
      addresses: [{ addressLine1: 'Plot 1, Industrial Area', countryCode: 'IN', stateId: 'STATE-IN-TN', city: 'Chennai', postalCode: '600001' }],
      contacts: [{ contactPerson: 'Ashok Kumar', mobileNumber: '+919876500022' }],
      taxRegistrations: [],
      isPrimaryBranch: true,
      bankAccounts: [
        {
          id: 'bank-1',
          bankName: 'State Bank',
          bankBranchName: 'Chennai Main',
          accountHolderName: 'Head Office Branch',
          accountNumber: '1234567890',
          confirmAccountNumber: '1234567890',
          accountTypeId: 'ACCOUNT_TYPE-SAVINGS',
          countryCode: 'IN',
          currencyCode: 'INR',
          accountPurposeId: 'ACCOUNT_PURPOSE-GENERAL',
          isPrimaryAccount: true,
        },
      ],
      branchStatus: 'active',
    };

    it('pre-fills the form and bank accounts from the existing branch and leaves create untouched', async () => {
      const { fixture, createBranch } = await setup(undefined, { branchIdParam: 'branch-1', getBranchForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['isEditMode']()).toBe(true);
      expect(page['editBranchId']()).toBe('branch-1');
      expect(page['form'].controls.branchName.value).toBe('Head Office Branch');
      expect(page['form'].controls.branchCode.value).toBe('HO-001');
      expect(page['contacts'].at(0).controls.dialCode.value).toBe('+91');
      expect(page['contacts'].at(0).controls.mobileNumberLocal.value).toBe('9876500022');
      expect(page['form'].controls.branchStatus.value).toBe('active');

      expect(page['bankAccounts'].length).toBe(1);
      expect(page['bankAccounts'].at(0).controls.accountNumber.value).toBe('1234567890');
      expect(page['bankAccounts'].at(0).controls.confirmAccountNumber.value).toBe('1234567890');

      expect(createBranch).not.toHaveBeenCalled();
    });

    it('calls updateBranch (not createBranch) when submitting in edit mode', async () => {
      const { fixture, createBranch, updateBranch } = await setup(undefined, {
        branchIdParam: 'branch-1',
        getBranchForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      await page['onSubmit']();

      expect(updateBranch).toHaveBeenCalledWith(
        'branch-1',
        expect.objectContaining({ branchCode: 'HO-001', contacts: [expect.objectContaining({ mobileNumber: '+919876500022' })] }),
      );
      expect(createBranch).not.toHaveBeenCalled();
      expect(page['savedSuccessfully']()).toBe(true);
    });

    it('sends the chosen status when flipping it to inactive and submitting', async () => {
      const { fixture, updateBranch } = await setup(undefined, { branchIdParam: 'branch-1', getBranchForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      page['form'].controls.branchStatus.setValue('inactive');
      await page['onSubmit']();

      expect(updateBranch).toHaveBeenCalledWith('branch-1', expect.objectContaining({ branchStatus: 'inactive' }));
    });
  });
});
