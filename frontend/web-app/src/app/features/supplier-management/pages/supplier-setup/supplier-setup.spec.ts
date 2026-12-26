import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { SupplierEditDetail } from '../../../../shared/models/supplier.model';
import { SupplierSetupPage } from './supplier-setup';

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

const TEST_ORGANIZATION_2: OrganizationListItem = { ...TEST_ORGANIZATION, id: 'org-2', organizationCode: 'RSC-002', organizationName: 'Rock Solid Aggregates Pvt Ltd' };

const TEST_BRANCH = { id: 'branch-9', branchName: 'Chengalpattu Crusher Plant', branchCode: 'CCP-001' };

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
  SUPPLIER_TYPE: [master('SUPPLIER_TYPE', 'RAW_MATERIAL', { masterName: 'Raw Material' })],
  PAYMENT_TERMS: [master('PAYMENT_TERMS', 'NET_30', { masterName: 'Net 30' })],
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

describe('SupplierSetupPage', () => {
  async function setup(
    createSupplierImpl?: () => Promise<unknown>,
    options?: {
      supplierIdParam?: string;
      getSupplierForEdit?: () => unknown;
      updateSupplier?: () => Promise<unknown>;
      listParentBranchOptions?: () => unknown;
      listOrganizations?: () => unknown;
    },
  ) {
    const createSupplier = vi.fn(createSupplierImpl ?? (() => Promise.resolve({ item: { supplierName: 'Acme Minerals', displayName: null }, warnings: [] })));
    const updateSupplier = vi.fn(
      options?.updateSupplier ?? (() => Promise.resolve({ item: { supplierName: 'Acme Minerals', displayName: null }, warnings: [] })),
    );
    const updateSupplierStatus = vi.fn(() => Promise.resolve({}));
    const getSupplierForEdit = vi.fn(options?.getSupplierForEdit ?? (() => of(null)));
    const getSupplierForView = vi.fn(() => of(null));
    const listSuppliers = vi.fn(() => of({ items: [], totalCount: 0 }));
    const getSummaryCounts = vi.fn(() => of({ total: 0, active: 0, inactive: 0 }));
    const listParentBranchOptions = vi.fn(options?.listParentBranchOptions ?? (() => of([TEST_BRANCH])));

    await TestBed.configureTestingModule({
      imports: [SupplierSetupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(options?.supplierIdParam ? { supplierId: options.supplierIdParam } : {}) } },
        },
        {
          provide: PlatformService,
          useValue: {
            getCountries: () => of([TEST_COUNTRY]),
            getMasters: (masterType: string) => of(MASTERS_BY_TYPE[masterType] ?? []),
          },
        },
        { provide: OrganizationService, useValue: { listOrganizations: vi.fn(options?.listOrganizations ?? (() => of([TEST_ORGANIZATION]))) } },
        { provide: BranchService, useValue: { listParentBranchOptions } },
        {
          provide: SupplierService,
          useValue: { createSupplier, updateSupplier, updateSupplierStatus, getSupplierForEdit, getSupplierForView, listSuppliers, getSummaryCounts },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SupplierSetupPage);
    fixture.detectChanges();
    return { fixture, createSupplier, updateSupplier, getSupplierForEdit, listParentBranchOptions };
  }

  function fillValidForm(page: SupplierSetupPage, associatedWith: 'organization' | 'branch' = 'organization') {
    page['form'].setValue({
      organizationId: 'org-1',
      associatedWith,
      branchId: associatedWith === 'branch' ? 'branch-9' : '',
      supplierName: 'Acme Minerals',
      supplierCode: 'ACME-001',
      displayName: '',
      supplierTypeId: 'SUPPLIER_TYPE-RAW_MATERIAL',
      entityNatureId: '',
      businessDescription: '',
      website: '',
      countryCode: 'IN',
      paymentTermsId: '',
      creditPeriodDays: '',
      currencyCode: '',
      remarks: '',
      supplierStatus: 'active',
    });
    page['addresses'].at(0).setValue({
      addressLine1: 'Plot 1, Industrial Area',
      addressLine2: '',
      stateId: 'STATE-IN-TN',
      district: '',
      city: 'Chennai',
      postalCode: '600001',
    });
  }

  it('blocks submission and marks fields touched when the form is invalid', async () => {
    const { fixture, createSupplier } = await setup();

    await fixture.componentInstance['onSubmit']();

    expect(createSupplier).not.toHaveBeenCalled();
    expect(fixture.componentInstance['form'].controls.supplierName.touched).toBe(true);
  });

  it('blocks "Next" when the current tab has invalid fields, without touching other tabs', async () => {
    // Two organizations on offer (rather than the default single-organization mock) so
    // organizationId is left genuinely unselected here - otherwise the single-organization
    // auto-select behavior would fill it in and this test would no longer be exercising a blocked,
    // invalid first tab.
    const { fixture } = await setup(undefined, { listOrganizations: () => of([TEST_ORGANIZATION, TEST_ORGANIZATION_2]) });
    const page = fixture.componentInstance;

    page['goNext']();

    expect(page['activeTabIndex']()).toBe(0);
    expect(page['form'].controls.organizationId.touched).toBe(true);
    expect(page['form'].controls.supplierName.touched).toBe(false);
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

  it('requires a branch once "Specific Branch" is chosen, and loads branch options for the selected organization', async () => {
    const { fixture, listParentBranchOptions } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.organizationId.setValue('org-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(listParentBranchOptions).toHaveBeenCalledWith('org-1');
    expect(page['branchOptions']()).toEqual([{ value: 'branch-9', label: 'CCP-001 - Chengalpattu Crusher Plant' }]);

    page['form'].controls.associatedWith.setValue('branch');
    fixture.detectChanges();

    expect(page['isBranchScoped']()).toBe(true);
    page['goNext']();
    expect(page['activeTabIndex']()).toBe(0);
    expect(page['branchIdError']()).toBeTruthy();
  });

  it('clears the branch selection when switching back to "Whole Organization"', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page, 'branch');

    page['form'].controls.associatedWith.setValue('organization');

    expect(page['form'].controls.branchId.value).toBe('');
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

  it('submits an organization-wide supplier without a branchId, and shows the success state', async () => {
    const { fixture, createSupplier } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page, 'organization');

    await page['onSubmit']();

    expect(createSupplier).toHaveBeenCalledWith(expect.objectContaining({ branchId: undefined, supplierCode: 'ACME-001' }));
    expect(page['savedSuccessfully']()).toBe(true);
  });

  it('submits a branch-scoped supplier with the selected branchId', async () => {
    const { fixture, createSupplier } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page, 'branch');

    await page['onSubmit']();

    expect(createSupplier).toHaveBeenCalledWith(expect.objectContaining({ branchId: 'branch-9' }));
  });

  it('never sends a supplierStatus when creating a new supplier', async () => {
    const { fixture, createSupplier } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    await page['onSubmit']();

    expect(createSupplier).toHaveBeenCalledWith(expect.objectContaining({ supplierStatus: undefined }));
  });

  it('opens the confirmation modal only once the form is valid, and submits from it', async () => {
    const { fixture, createSupplier } = await setup();
    const page = fixture.componentInstance;

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(false);
    expect(createSupplier).not.toHaveBeenCalled();

    fillValidForm(page);

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['confirmationSummary']().supplierName).toBe('Acme Minerals');
    expect(page['confirmationSummary']().associatedWith).toBe('Whole Organization');

    await page['confirmAndSubmit']();

    expect(page['confirmationOpen']()).toBe(true);
    expect(page['savedSuccessfully']()).toBe(true);
    expect(createSupplier).toHaveBeenCalledWith(expect.objectContaining({ supplierCode: 'ACME-001' }));
  });

  it('navigates to the dashboard or the supplier list once the user picks, after a successful save', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['goToDashboardAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);

    await page['goToListAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers']);
  });

  it('navigates to the supplier list when the back button is used', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToSupplierList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers']);
  });

  it('maps a server-side bank account field error onto the Bank Details tab and the right control', async () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: { success: false, message: 'Invalid request', errors: [{ field: 'bankAccounts.0.accountTypeId', message: 'Invalid account type' }] },
    });
    const { fixture, createSupplier } = await setup();
    createSupplier.mockRejectedValueOnce(errorResponse);

    const page = fixture.componentInstance;
    fillValidForm(page);
    page['addBankAccount']();
    page['bankAccounts'].at(0).setValue({
      bankName: 'State Bank',
      bankBranchName: 'Chennai Main',
      accountHolderName: 'Acme Minerals',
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
    page['activeTabIndex'].set(0);

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(5);
    const accountTypeControl = page['bankAccounts'].at(0).controls.accountTypeId;
    expect(accountTypeControl.hasError('server')).toBe(true);
    expect(accountTypeControl.getError('server')).toBe('Invalid account type');
  });

  describe('edit mode (/:supplierId/edit)', () => {
    const EDIT_DETAIL: SupplierEditDetail = {
      id: 'supplier-1',
      organizationId: 'org-1',
      branchId: 'branch-9',
      supplierTypeId: 'SUPPLIER_TYPE-RAW_MATERIAL',
      supplierName: 'Acme Minerals',
      supplierCode: 'ACME-001',
      addresses: [{ addressLine1: 'Plot 1, Industrial Area', countryCode: 'IN', stateId: 'STATE-IN-TN', city: 'Chennai' }],
      contacts: [{ contactPerson: 'Site Manager', mobileNumber: '+919876500022' }],
      taxRegistrations: [],
      bankAccounts: [
        {
          id: 'bank-1',
          bankName: 'State Bank',
          bankBranchName: 'Chennai Main',
          accountHolderName: 'Acme Minerals',
          accountNumber: '1234567890',
          confirmAccountNumber: '1234567890',
          accountTypeId: 'ACCOUNT_TYPE-SAVINGS',
          countryCode: 'IN',
          currencyCode: 'INR',
          accountPurposeId: 'ACCOUNT_PURPOSE-GENERAL',
          isPrimaryAccount: true,
        },
      ],
      supplierStatus: 'active',
    };

    it('pre-fills the form and bank accounts from the existing supplier and leaves create untouched', async () => {
      const { fixture, createSupplier } = await setup(undefined, { supplierIdParam: 'supplier-1', getSupplierForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['isEditMode']()).toBe(true);
      expect(page['editSupplierId']()).toBe('supplier-1');
      expect(page['form'].controls.supplierName.value).toBe('Acme Minerals');
      expect(page['form'].controls.supplierCode.value).toBe('ACME-001');
      expect(page['form'].controls.associatedWith.value).toBe('branch');
      expect(page['form'].controls.branchId.value).toBe('branch-9');
      expect(page['contacts'].at(0).controls.dialCode.value).toBe('+91');
      expect(page['contacts'].at(0).controls.mobileNumberLocal.value).toBe('9876500022');
      expect(page['form'].controls.supplierStatus.value).toBe('active');

      expect(page['bankAccounts'].length).toBe(1);
      expect(page['bankAccounts'].at(0).controls.accountNumber.value).toBe('1234567890');

      expect(createSupplier).not.toHaveBeenCalled();
    });

    it('calls updateSupplier (not createSupplier) when submitting in edit mode', async () => {
      const { fixture, createSupplier, updateSupplier } = await setup(undefined, {
        supplierIdParam: 'supplier-1',
        getSupplierForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      await page['onSubmit']();

      expect(updateSupplier).toHaveBeenCalledWith('supplier-1', expect.objectContaining({ supplierCode: 'ACME-001', branchId: 'branch-9' }));
      expect(createSupplier).not.toHaveBeenCalled();
      expect(page['savedSuccessfully']()).toBe(true);
    });

    it('sends the chosen status when flipping it to inactive and submitting', async () => {
      const { fixture, updateSupplier } = await setup(undefined, { supplierIdParam: 'supplier-1', getSupplierForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      page['form'].controls.supplierStatus.setValue('inactive');
      await page['onSubmit']();

      expect(updateSupplier).toHaveBeenCalledWith('supplier-1', expect.objectContaining({ supplierStatus: 'inactive' }));
    });
  });
});
