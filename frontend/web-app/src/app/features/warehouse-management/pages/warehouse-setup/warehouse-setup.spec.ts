import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { Country } from '../../../../shared/models/country.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { WarehouseEditDetail } from '../../../../shared/models/warehouse.model';
import { WarehouseSetupPage } from './warehouse-setup';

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
  WAREHOUSE_TYPE: [master('WAREHOUSE_TYPE', 'FINISHED_GOODS', { masterName: 'Finished Goods' })],
  CAPACITY_UOM: [master('CAPACITY_UOM', 'MT', { masterName: 'MT' })],
  STATE: [master('STATE', 'IN-TN', { masterName: 'Tamil Nadu', countryCode: 'IN' })],
};

describe('WarehouseSetupPage', () => {
  async function setup(
    createWarehouseImpl?: () => Promise<unknown>,
    options?: {
      warehouseIdParam?: string;
      getWarehouseForEdit?: () => unknown;
      updateWarehouse?: () => Promise<unknown>;
      listParentBranchOptions?: () => unknown;
    },
  ) {
    const createWarehouse = vi.fn(createWarehouseImpl ?? (() => Promise.resolve({ warehouseName: 'Finished Goods Warehouse' })));
    const updateWarehouse = vi.fn(options?.updateWarehouse ?? (() => Promise.resolve({ warehouseName: 'Finished Goods Warehouse' })));
    const getWarehouseForEdit = vi.fn(options?.getWarehouseForEdit ?? (() => of(null)));
    const listParentBranchOptions = vi.fn(options?.listParentBranchOptions ?? (() => of([])));

    await TestBed.configureTestingModule({
      imports: [WarehouseSetupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(options?.warehouseIdParam ? { warehouseId: options.warehouseIdParam } : {}) } },
        },
        {
          provide: PlatformService,
          useValue: {
            getCountries: () => of([TEST_COUNTRY]),
            getMasters: (masterType: string) => of(MASTERS_BY_TYPE[masterType] ?? []),
          },
        },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([TEST_ORGANIZATION]) } },
        { provide: BranchService, useValue: { listParentBranchOptions } },
        { provide: WarehouseService, useValue: { createWarehouse, updateWarehouse, getWarehouseForEdit } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(WarehouseSetupPage);
    fixture.detectChanges();
    return { fixture, createWarehouse, updateWarehouse, getWarehouseForEdit, listParentBranchOptions };
  }

  function fillValidForm(page: WarehouseSetupPage) {
    page['form'].setValue({
      organizationId: 'org-1',
      branchId: 'branch-1',
      warehouseCode: 'WH-001',
      warehouseName: 'Finished Goods Warehouse',
      warehouseTypeId: 'WAREHOUSE_TYPE-FINISHED_GOODS',
      warehouseDescription: '',
      countryCode: 'IN',
      isDefault: false,
      storageLocationTrackingEnabled: true,
      allowMultipleProducts: true,
      allowNegativeStock: false,
      capacity: '',
      capacityUomId: '',
      remarks: '',
      warehouseStatus: 'active',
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
    const { fixture, createWarehouse } = await setup();

    await fixture.componentInstance['onSubmit']();

    expect(createWarehouse).not.toHaveBeenCalled();
    expect(fixture.componentInstance['form'].controls.warehouseName.touched).toBe(true);
  });

  it('jumps to the first invalid tab and focuses it when submission is blocked', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);
    page['activeTabIndex'].set(4);
    page['addresses'].at(0).controls.addressLine1.setValue('');

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(2);
  });

  it('blocks "Next" when the current tab has invalid fields, without touching other tabs', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goNext']();

    expect(page['activeTabIndex']()).toBe(0);
    expect(page['form'].controls.organizationId.touched).toBe(true);
    expect(page['addresses'].at(0).controls.addressLine1.touched).toBe(false);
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

    page['goToTab'](4);

    expect(page['activeTabIndex']()).toBe(4);
    expect(page['isLastTab']()).toBe(true);
  });

  it('loads branch options when an organization is selected', async () => {
    const branchOption = { id: 'branch-1', branchName: 'Chennai Manufacturing Plant', branchCode: 'CMP-001' };
    const { fixture, listParentBranchOptions } = await setup(undefined, { listParentBranchOptions: () => of([branchOption]) });
    const page = fixture.componentInstance;

    page['form'].controls.organizationId.setValue('org-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(listParentBranchOptions).toHaveBeenCalledWith('org-1');
    expect(page['branches']()).toEqual([branchOption]);
  });

  it('loads states when a country is selected', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.countryCode.setValue('IN');
    fixture.detectChanges();
    await Promise.resolve();

    expect(page['states']().map((s) => s.masterCode)).toContain('IN-TN');
  });

  it('adds and removes an address row, keeping at least one', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['addresses'].length).toBe(1);

    page['addAddress']();
    expect(page['addresses'].length).toBe(2);

    page['removeAddress'](1);
    expect(page['addresses'].length).toBe(1);

    page['removeAddress'](0);
    expect(page['addresses'].length).toBe(1);
  });

  it('adds and removes a contact row', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['contacts'].length).toBe(0);

    page['addContact']();
    expect(page['contacts'].length).toBe(1);

    page['removeContact'](0);
    expect(page['contacts'].length).toBe(0);
  });

  it('rejects a negative capacity value', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.capacity.setValue('-5');
    page['form'].controls.capacity.markAsTouched();

    expect(page['form'].controls.capacity.invalid).toBe(true);
    expect(page['capacityError']()).toBe('Capacity cannot be negative');
  });

  it('submits the form and shows the success state', async () => {
    const { fixture, createWarehouse } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    await page['onSubmit']();

    expect(createWarehouse).toHaveBeenCalledWith(expect.objectContaining({ warehouseCode: 'WH-001', branchId: 'branch-1' }));
    expect(page['savedSuccessfully']()).toBe(true);
  });

  it('never sends a warehouseStatus when creating a new warehouse', async () => {
    const { fixture, createWarehouse } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    await page['onSubmit']();

    expect(createWarehouse).toHaveBeenCalledWith(expect.objectContaining({ warehouseStatus: undefined }));
  });

  it('opens the confirmation modal only once the form is valid, and submits from it', async () => {
    const { fixture, createWarehouse } = await setup();
    const page = fixture.componentInstance;

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(false);
    expect(createWarehouse).not.toHaveBeenCalled();

    fillValidForm(page);

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['confirmationSummary']().warehouseName).toBe('Finished Goods Warehouse');

    await page['confirmAndSubmit']();

    expect(page['confirmationOpen']()).toBe(true);
    expect(page['savedSuccessfully']()).toBe(true);
    expect(createWarehouse).toHaveBeenCalledWith(expect.objectContaining({ warehouseCode: 'WH-001' }));
  });

  it('navigates to the dashboard or the warehouse list once the user picks, after a successful save', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['goToDashboardAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);

    await page['goToListAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses']);
  });

  it('navigates to the warehouse list when the back button is used', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToWarehouseList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses']);
  });

  it('maps a server-side contact field error onto the Contact tab and the right control', async () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: { success: false, message: 'Invalid request', errors: [{ field: 'contacts.0.contactPerson', message: 'Invalid contact person' }] },
    });
    const { fixture, createWarehouse } = await setup();
    createWarehouse.mockRejectedValueOnce(errorResponse);

    const page = fixture.componentInstance;
    fillValidForm(page);
    page['addContact']();
    page['contacts'].at(0).setValue({ contactPerson: 'Site Manager', mobileNumber: '', email: '', landlineNumber: '' });
    page['activeTabIndex'].set(0);

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(3);
    const contactPersonControl = page['contacts'].at(0).controls.contactPerson;
    expect(contactPersonControl.hasError('server')).toBe(true);
    expect(contactPersonControl.getError('server')).toBe('Invalid contact person');
  });

  describe('edit mode (/:warehouseId/edit)', () => {
    const EDIT_DETAIL: WarehouseEditDetail = {
      id: 'warehouse-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      warehouseCode: 'WH-001',
      warehouseName: 'Finished Goods Warehouse',
      warehouseTypeId: 'WAREHOUSE_TYPE-FINISHED_GOODS',
      addresses: [{ addressLine1: 'Plot 1, Industrial Area', countryCode: 'IN', stateId: 'STATE-IN-TN', city: 'Chennai' }],
      contacts: [{ contactPerson: 'Site Manager', mobileNumber: '+919876500022' }],
      isDefault: true,
      storageLocationTrackingEnabled: true,
      allowMultipleProducts: true,
      allowNegativeStock: false,
      warehouseStatus: 'active',
    };

    it('pre-fills the form from the existing warehouse and leaves create untouched', async () => {
      const { fixture, createWarehouse } = await setup(undefined, { warehouseIdParam: 'warehouse-1', getWarehouseForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['isEditMode']()).toBe(true);
      expect(page['editWarehouseId']()).toBe('warehouse-1');
      expect(page['form'].controls.warehouseName.value).toBe('Finished Goods Warehouse');
      expect(page['form'].controls.warehouseCode.value).toBe('WH-001');
      expect(page['form'].controls.warehouseStatus.value).toBe('active');
      expect(page['addresses'].at(0).controls.addressLine1.value).toBe('Plot 1, Industrial Area');
      expect(page['contacts'].at(0).controls.contactPerson.value).toBe('Site Manager');

      expect(createWarehouse).not.toHaveBeenCalled();
    });

    it('calls updateWarehouse (not createWarehouse) when submitting in edit mode', async () => {
      const { fixture, createWarehouse, updateWarehouse } = await setup(undefined, {
        warehouseIdParam: 'warehouse-1',
        getWarehouseForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      await page['onSubmit']();

      expect(updateWarehouse).toHaveBeenCalledWith('warehouse-1', expect.objectContaining({ warehouseCode: 'WH-001', branchId: 'branch-1' }));
      expect(createWarehouse).not.toHaveBeenCalled();
      expect(page['savedSuccessfully']()).toBe(true);
    });

    it('sends the chosen status when flipping it to inactive and submitting', async () => {
      const { fixture, updateWarehouse } = await setup(undefined, { warehouseIdParam: 'warehouse-1', getWarehouseForEdit: () => of(EDIT_DETAIL) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      page['form'].controls.warehouseStatus.setValue('inactive');
      await page['onSubmit']();

      expect(updateWarehouse).toHaveBeenCalledWith('warehouse-1', expect.objectContaining({ warehouseStatus: 'inactive' }));
    });

    it('shows a load error when no warehouse is found to edit', async () => {
      const { fixture } = await setup(undefined, { warehouseIdParam: 'warehouse-1', getWarehouseForEdit: () => of(null) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['serverError']()).toBe('No warehouse was found to edit.');
    });

    it('shows a load error when the edit request fails', async () => {
      const { fixture } = await setup(undefined, {
        warehouseIdParam: 'warehouse-1',
        getWarehouseForEdit: () => throwError(() => new HttpErrorResponse({ status: 500, error: { success: false, message: 'Server error' } })),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['serverError']()).toBe('Server error');
    });
  });
});
