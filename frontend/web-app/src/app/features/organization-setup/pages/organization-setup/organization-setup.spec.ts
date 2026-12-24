import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type { OrganizationEditDetail } from '../../../../shared/models/organization.model';
import { OrganizationSetupPage } from './organization-setup';

const TEST_COUNTRY: Country = {
  id: 'country-in',
  iso2: 'IN',
  name: 'India',
  dialCode: '+91',
  defaultCurrencyCode: 'INR',
  defaultTimezone: 'Asia/Kolkata',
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
  ORGANIZATION_TYPE: [master('ORGANIZATION_TYPE', 'PRIVATE_LIMITED', { masterName: 'Private Limited' })],
  INDUSTRY_TYPE: [master('INDUSTRY_TYPE', 'CRUSHER', { masterName: 'Crusher' })],
  CURRENCY: [master('CURRENCY', 'INR', { masterName: 'Indian Rupee' })],
  TIME_ZONE: [master('TIME_ZONE', 'Asia/Kolkata', { masterName: 'India Standard Time' })],
  DATE_FORMAT: [master('DATE_FORMAT', 'DD-MM-YYYY')],
  NUMBER_FORMAT: [master('NUMBER_FORMAT', 'EN_IN')],
  LANGUAGE: [master('LANGUAGE', 'en', { masterName: 'English' })],
  ADDRESS_TYPE: [master('ADDRESS_TYPE', 'REGISTERED_OFFICE', { masterName: 'Registered Office' })],
  TAX_REGISTRATION_STATUS: [master('TAX_REGISTRATION_STATUS', 'REGISTERED', { masterName: 'Registered' })],
  STATE: [master('STATE', 'IN-TN', { masterName: 'Tamil Nadu', countryCode: 'IN' })],
  TAX_TYPE: [
    master('TAX_TYPE', 'IN-GST', {
      masterName: 'Goods and Services Tax',
      countryCode: 'IN',
      metadata: { fieldLabel: 'GSTIN', minLength: 15, maxLength: 15, registrationRequired: true, expiryDateApplicable: false },
    }),
  ],
  // Tamil Nadu's GST jurisdiction code ('29') - matches the fixture GSTINs below, which all start
  // with 29, so the Indian-tax-id validator's recognized-state-code check doesn't reject them.
  GST_STATE_CODE: [master('GST_STATE_CODE', '29', { masterName: 'Tamil Nadu', countryCode: 'IN' })],
};

function fakeFile(name: string, type: string, sizeBytes: number): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

describe('OrganizationSetupPage', () => {
  // jsdom's Blob doesn't implement the bytes-reading Vitest needs for a real
  // URL.createObjectURL/revokeObjectURL - stub both so logo-preview tests don't depend on them.
  // Assigning directly (rather than replacing the global URL) keeps URL a working constructor,
  // which Angular's router test providers rely on internally.
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  async function setup(
    createOrganizationImpl?: () => Promise<unknown>,
    uploadLogoImpl?: () => Promise<unknown>,
    options?: { editQueryParam?: string; getOrganizationForEdit?: () => unknown; updateOrganization?: () => Promise<unknown> },
  ) {
    const createOrganization = vi.fn(
      createOrganizationImpl ?? (() => Promise.resolve({ item: { organizationName: 'Rock Solid Crushers Pvt Ltd', displayName: null }, warnings: [] })),
    );
    const updateOrganization = vi.fn(
      options?.updateOrganization ??
        (() => Promise.resolve({ item: { organizationName: 'Rock Solid Crushers Pvt Ltd', displayName: null }, warnings: [] })),
    );
    const uploadLogo = vi.fn(uploadLogoImpl ?? (() => Promise.resolve()));
    const getOrganizationForEdit = vi.fn(options?.getOrganizationForEdit ?? (() => of(null)));

    await TestBed.configureTestingModule({
      imports: [OrganizationSetupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(options?.editQueryParam ? { edit: options.editQueryParam } : {}) } },
        },
        {
          provide: PlatformService,
          useValue: {
            getCountries: () => of([TEST_COUNTRY]),
            getMasters: (masterType: string) => of(MASTERS_BY_TYPE[masterType] ?? []),
          },
        },
        {
          provide: OrganizationService,
          useValue: { createOrganization, updateOrganization, uploadLogo, getOrganizationForEdit },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(OrganizationSetupPage);
    fixture.detectChanges();
    return { fixture, createOrganization, updateOrganization, uploadLogo, getOrganizationForEdit };
  }

  function fillValidForm(page: OrganizationSetupPage) {
    page['form'].setValue({
      organizationName: 'Rock Solid Crushers Pvt Ltd',
      displayName: '',
      organizationCode: 'RSC-001',
      organizationTypeId: 'ORGANIZATION_TYPE-PRIVATE_LIMITED',
      industryTypeId: 'INDUSTRY_TYPE-CRUSHER',
      entityNatureId: '',
      businessDescription: '',
      website: '',
      countryCode: 'IN',
      baseCurrencyCode: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD-MM-YYYY',
      numberFormat: 'EN_IN',
      languageCode: 'en',
      primaryContactPerson: 'Ashok Kumar',
      businessEmail: 'contact@example.com',
      contactDialCode: '+91',
      mobileNumberLocal: '9876500022',
      alternateContactNumber: '',
      organizationStatus: 'active',
    });

    page['addresses'].at(0).setValue({
      addressTypeId: 'ADDRESS_TYPE-REGISTERED_OFFICE',
      addressLine1: 'Plot 12, Industrial Estate',
      addressLine2: '',
      stateId: 'STATE-IN-TN',
      city: 'Chennai',
      postalCode: '600001',
      landmark: '',
    });
  }

  it('blocks submission and marks fields touched when the form is invalid', async () => {
    const { fixture, createOrganization } = await setup();

    await fixture.componentInstance['onSubmit']();

    expect(createOrganization).not.toHaveBeenCalled();
    expect(fixture.componentInstance['form'].controls.organizationName.touched).toBe(true);
  });

  it('jumps to the first invalid tab and focuses it when submission is blocked', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);
    page['activeTabIndex'].set(4);
    page['form'].controls.primaryContactPerson.setValue('');

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(3);
  });

  it('blocks "Next" when the current tab has invalid fields, without touching other tabs', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goNext']();

    expect(page['activeTabIndex']()).toBe(0);
    expect(page['form'].controls.organizationName.touched).toBe(true);
    expect(page['form'].controls.primaryContactPerson.touched).toBe(false);
  });

  it('advances to the next tab once the current tab is valid, and "Back" returns to the previous one', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    page['goNext']();
    expect(page['activeTabIndex']()).toBe(1);

    page['goBack']();
    expect(page['activeTabIndex']()).toBe(0);
  });

  it('lets a tab be opened directly by clicking its header', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goToTab'](4);

    expect(page['activeTabIndex']()).toBe(4);
    expect(page['isLastTab']()).toBe(true);
  });

  it('loads states, tax types and suggests currency/timezone when a country is selected', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();

    expect(page['states']().map((s) => s.masterCode)).toContain('IN-TN');
    expect(page['availableTaxTypes']().map((t) => t.masterCode)).toContain('IN-GST');
    expect(page['form'].controls.baseCurrencyCode.value).toBe('INR');
    expect(page['form'].controls.timezone.value).toBe('Asia/Kolkata');
  });

  it('adds and removes a tax registration form group when a tax type is toggled', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();

    const gst = page['availableTaxTypes']()[0];
    expect(page['isTaxTypeSelected'](gst.id)).toBe(false);

    page['toggleTaxType'](gst, true);
    expect(page['isTaxTypeSelected'](gst.id)).toBe(true);
    expect(page['taxRegistrations'].length).toBe(1);

    page['toggleTaxType'](gst, false);
    expect(page['isTaxTypeSelected'](gst.id)).toBe(false);
    expect(page['taxRegistrations'].length).toBe(0);
  });

  it('suggests an organization code from the organization name until the user edits it', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.organizationName.setValue('Rock Solid Crushers Pvt Ltd!');
    expect(page['form'].controls.organizationCode.value).toBe('ROCK-SOLID-CRUSHERS-PVT-LTD');

    page['form'].controls.organizationCode.setValue('CUSTOM-CODE');
    page['form'].controls.organizationName.setValue('A Different Name');
    expect(page['form'].controls.organizationCode.value).toBe('CUSTOM-CODE');
  });

  it('submits a combined E.164 mobile number and shows the success state instead of auto-navigating', async () => {
    const { fixture, createOrganization } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    await page['onSubmit']();

    expect(createOrganization).toHaveBeenCalledWith(expect.objectContaining({ mobileNumber: '+919876500022' }));
    expect(page['creationSucceeded']()).toBe(true);
  });

  it('navigates to the dashboard or the organizations list once the user picks, after a successful create', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['onSubmit']();
    expect(navigateSpy).not.toHaveBeenCalled();

    await page['goToDashboardAfterCreate']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard'], { queryParams: { organizationCreated: 'true' } });

    await page['goToListAfterCreate']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organizations']);
  });

  it('rejects a selected logo file that is not an accepted image type', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['onLogoFileChosen'](fakeFile('logo.txt', 'text/plain', 10));

    expect(page['logoFileError']()).toBe('Logo must be a PNG, JPG/JPEG or WEBP image');
    expect(page['selectedLogoFile']()).toBeNull();
  });

  it('rejects a selected logo file larger than 5 MB', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['onLogoFileChosen'](fakeFile('logo.png', 'image/png', 6 * 1024 * 1024));

    expect(page['logoFileError']()).toBe('Logo must be at most 5 MB');
    expect(page['selectedLogoFile']()).toBeNull();
  });

  it('uploads the selected logo after organization creation succeeds', async () => {
    const { fixture, uploadLogo } = await setup();
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    const file = fakeFile('logo.png', 'image/png', 1024);
    page['onLogoFileChosen'](file);
    expect(page['selectedLogoFile']()).toBe(file);

    await page['onSubmit']();

    expect(uploadLogo).toHaveBeenCalledWith(file);
    expect(page['creationSucceeded']()).toBe(true);
    expect(page['logoUploadWarning']()).toBe(false);
  });

  it('still succeeds, with a logo warning, when the logo upload fails - and carries that warning through to the dashboard link', async () => {
    const { fixture } = await setup(undefined, () => Promise.reject(new Error('upload failed')));
    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    page['onLogoFileChosen'](fakeFile('logo.png', 'image/png', 1024));

    await page['onSubmit']();

    expect(page['creationSucceeded']()).toBe(true);
    expect(page['logoUploadWarning']()).toBe(true);

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['goToDashboardAfterCreate']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard'], {
      queryParams: { organizationCreated: 'true', logoWarning: 'true' },
    });
  });

  it('navigates to the organizations list when the back button is used', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToOrganizationList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organizations']);
  });

  it('maps a server-side address field error onto the corresponding address row control', async () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: { success: false, message: 'Invalid request', errors: [{ field: 'addresses.0.stateId', message: 'Invalid state' }] },
    });
    const { fixture, createOrganization } = await setup();
    createOrganization.mockRejectedValueOnce(errorResponse);

    const page = fixture.componentInstance;
    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    await page['onSubmit']();

    const stateControl = page['addresses'].at(0).controls.stateId;
    expect(stateControl.hasError('server')).toBe(true);
    expect(stateControl.getError('server')).toBe('Invalid state');
  });

  it('adds and removes an additional contact row', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['additionalContacts'].length).toBe(0);

    page['addContact']();
    expect(page['additionalContacts'].length).toBe(1);

    page['removeContact'](0);
    expect(page['additionalContacts'].length).toBe(0);
  });

  it('adds an address row and refuses to remove the last remaining one', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['addresses'].length).toBe(1);

    page['addAddress']();
    expect(page['addresses'].length).toBe(2);

    page['removeAddress'](0);
    expect(page['addresses'].length).toBe(1);

    page['removeAddress'](0);
    expect(page['addresses'].length).toBe(1);
  });

  it('opens the confirmation modal only once the form is valid, and submits from it', async () => {
    const { fixture, createOrganization } = await setup();
    const page = fixture.componentInstance;

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(false);
    expect(createOrganization).not.toHaveBeenCalled();

    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    fillValidForm(page);

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['confirmationSummary']().organizationName).toBe('Rock Solid Crushers Pvt Ltd');
    // Space between the dial code and the local number in the summary, unlike the concatenated
    // form actually sent to the API.
    expect(page['confirmationSummary']().mobileNumber).toBe('+91 9876500022');

    await page['confirmAndSubmit']();

    // The modal stays open, now showing the success state with "Go to Dashboard" / "Back to
    // List Page" - it no longer closes/auto-navigates on its own.
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['creationSucceeded']()).toBe(true);
    expect(createOrganization).toHaveBeenCalledWith(expect.objectContaining({ addresses: expect.any(Array), additionalContacts: [] }));
  });

  describe('edit mode (?edit=true)', () => {
    const EDIT_DETAIL: OrganizationEditDetail = {
      id: 'org-1',
      organizationName: 'Rock Solid Crushers Pvt Ltd',
      displayName: 'Rock Solid',
      organizationCode: 'RSC-001',
      organizationTypeId: 'ORGANIZATION_TYPE-PRIVATE_LIMITED',
      industryTypeId: 'INDUSTRY_TYPE-CRUSHER',
      countryCode: 'IN',
      baseCurrencyCode: 'INR',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD-MM-YYYY',
      numberFormat: 'EN_IN',
      languageCode: 'en',
      taxRegistrations: [
        { taxTypeId: 'TAX_TYPE-IN-GST', registrationNumber: '29ABCDE1234F1ZW', registrationStatusId: 'TAX_REGISTRATION_STATUS-REGISTERED' },
      ],
      primaryContactPerson: 'Ashok Kumar',
      businessEmail: 'contact@example.com',
      mobileNumber: '+919876500022',
      addresses: [
        {
          addressTypeId: 'ADDRESS_TYPE-REGISTERED_OFFICE',
          addressLine1: 'Plot 12, Industrial Estate',
          countryCode: 'IN',
          stateId: 'STATE-IN-TN',
          city: 'Chennai',
          postalCode: '600001',
        },
      ],
      additionalContacts: [{ contactPerson: 'Priya Singh', email: 'priya@example.com', mobileNumber: '+919876500033' }],
      hasLogo: true,
      organizationStatus: 'active',
    };

    it('pre-fills the form from the existing organization and leaves create untouched', async () => {
      const { fixture, createOrganization } = await setup(undefined, undefined, {
        editQueryParam: 'true',
        getOrganizationForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['isEditMode']()).toBe(true);
      expect(page['editOrganizationId']()).toBe('org-1');
      expect(page['existingLogoPresent']()).toBe(true);
      expect(page['form'].controls.organizationName.value).toBe('Rock Solid Crushers Pvt Ltd');
      expect(page['form'].controls.organizationCode.value).toBe('RSC-001');
      expect(page['form'].controls.countryCode.value).toBe('IN');
      expect(page['form'].controls.contactDialCode.value).toBe('+91');
      expect(page['form'].controls.mobileNumberLocal.value).toBe('9876500022');
      expect(page['form'].controls.organizationStatus.value).toBe('active');
      expect(page['selectedCountryName']()).toBe('India');

      expect(page['taxRegistrations'].length).toBe(1);
      expect(page['taxRegistrations'].at(0).controls.registrationNumber.value).toBe('29ABCDE1234F1ZW');

      expect(page['addresses'].length).toBe(1);
      expect(page['addresses'].at(0).controls.city.value).toBe('Chennai');

      expect(page['additionalContacts'].length).toBe(1);
      expect(page['additionalContacts'].at(0).controls.contactPerson.value).toBe('Priya Singh');
      expect(page['additionalContacts'].at(0).controls.dialCode.value).toBe('+91');
      expect(page['additionalContacts'].at(0).controls.mobileLocal.value).toBe('9876500033');

      expect(createOrganization).not.toHaveBeenCalled();
    });

    it('calls updateOrganization (not createOrganization) when submitting in edit mode', async () => {
      const { fixture, createOrganization, updateOrganization } = await setup(undefined, undefined, {
        editQueryParam: 'true',
        getOrganizationForEdit: () => of(EDIT_DETAIL),
        updateOrganization: () =>
          Promise.resolve({ item: { organizationName: 'Rock Solid Crushers Pvt Ltd', displayName: 'Rock Solid' }, warnings: [] }),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      await page['onSubmit']();

      expect(updateOrganization).toHaveBeenCalledWith(expect.objectContaining({ organizationCode: 'RSC-001', mobileNumber: '+919876500022' }));
      expect(createOrganization).not.toHaveBeenCalled();
      expect(page['creationSucceeded']()).toBe(true);
    });

    it('sends the chosen status when flipping it to inactive and submitting', async () => {
      const { fixture, updateOrganization } = await setup(undefined, undefined, {
        editQueryParam: 'true',
        getOrganizationForEdit: () => of(EDIT_DETAIL),
        updateOrganization: () =>
          Promise.resolve({ item: { organizationName: 'Rock Solid Crushers Pvt Ltd', displayName: 'Rock Solid' }, warnings: [] }),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      page['form'].controls.organizationStatus.setValue('inactive');
      await page['onSubmit']();

      expect(updateOrganization).toHaveBeenCalledWith(expect.objectContaining({ organizationStatus: 'inactive' }));
    });
  });

  it('never sends an organizationStatus when creating a new organization', async () => {
    const { fixture, createOrganization } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    await page['onSubmit']();

    expect(createOrganization).toHaveBeenCalledWith(expect.objectContaining({ organizationStatus: undefined }));
  });
});
