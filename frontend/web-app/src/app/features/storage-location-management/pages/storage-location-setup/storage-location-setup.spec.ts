import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type { StorageLocationEditDetail } from '../../../../shared/models/storage-location.model';
import { StorageLocationSetupPage } from './storage-location-setup';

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
  STORAGE_LOCATION_TYPE: [master('STORAGE_LOCATION_TYPE', 'STOCKYARD', { masterName: 'Stockyard' })],
  CAPACITY_UOM: [master('CAPACITY_UOM', 'MT', { masterName: 'MT' })],
};

describe('StorageLocationSetupPage', () => {
  async function setup(
    createStorageLocationImpl?: () => Promise<unknown>,
    options?: {
      storageLocationIdParam?: string;
      getStorageLocationForEdit?: () => unknown;
      updateStorageLocation?: () => Promise<unknown>;
      listParentBranchOptions?: () => unknown;
      listActiveByBranch?: () => unknown;
      listActiveByWarehouse?: () => unknown;
      warehouseListActiveByBranch?: () => unknown;
    },
  ) {
    const createStorageLocation = vi.fn(createStorageLocationImpl ?? (() => Promise.resolve({ storageLocationName: 'Raw Stone Stockyard' })));
    const updateStorageLocation = vi.fn(options?.updateStorageLocation ?? (() => Promise.resolve({ storageLocationName: 'Raw Stone Stockyard' })));
    const getStorageLocationForEdit = vi.fn(options?.getStorageLocationForEdit ?? (() => of(null)));
    const listParentBranchOptions = vi.fn(options?.listParentBranchOptions ?? (() => of([])));
    const listActiveByBranch = vi.fn(options?.listActiveByBranch ?? (() => of([])));
    const listActiveByWarehouse = vi.fn(options?.listActiveByWarehouse ?? (() => of([])));
    const warehouseListActiveByBranch = vi.fn(options?.warehouseListActiveByBranch ?? (() => of([])));

    await TestBed.configureTestingModule({
      imports: [StorageLocationSetupPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap(options?.storageLocationIdParam ? { storageLocationId: options.storageLocationIdParam } : {}) },
          },
        },
        { provide: PlatformService, useValue: { getMasters: (masterType: string) => of(MASTERS_BY_TYPE[masterType] ?? []) } },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([TEST_ORGANIZATION]) } },
        { provide: BranchService, useValue: { listParentBranchOptions } },
        { provide: WarehouseService, useValue: { listActiveByBranch: warehouseListActiveByBranch } },
        {
          provide: StorageLocationService,
          useValue: { createStorageLocation, updateStorageLocation, getStorageLocationForEdit, listActiveByBranch, listActiveByWarehouse },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(StorageLocationSetupPage);
    fixture.detectChanges();
    return { fixture, createStorageLocation, updateStorageLocation, getStorageLocationForEdit, listActiveByBranch, listActiveByWarehouse };
  }

  function fillValidForm(page: StorageLocationSetupPage) {
    page['form'].setValue({
      organizationId: 'org-1',
      branchId: 'branch-1',
      belongsTo: 'branch',
      warehouseId: '',
      storageLocationCode: 'SL-001',
      storageLocationName: 'Raw Stone Stockyard',
      storageLocationTypeId: 'STORAGE_LOCATION_TYPE-STOCKYARD',
      description: '',
      parentStorageLocationId: '',
      capacity: '',
      capacityUomId: '',
      inventoryTrackingEnabled: true,
      allowMultipleProducts: true,
      allowNegativeStock: false,
      remarks: '',
      storageLocationStatus: 'active',
    });
  }

  it('blocks submission and marks fields touched when the form is invalid', async () => {
    const { fixture, createStorageLocation } = await setup();

    await fixture.componentInstance['onSubmit']();

    expect(createStorageLocation).not.toHaveBeenCalled();
    expect(fixture.componentInstance['form'].controls.storageLocationName.touched).toBe(true);
  });

  it('blocks "Next" when the current tab has invalid fields, without touching other tabs', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['goNext']();

    expect(page['activeTabIndex']()).toBe(0);
    expect(page['form'].controls.organizationId.touched).toBe(true);
    expect(page['form'].controls.capacity.touched).toBe(false);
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

  it('defaults to branch-level (no warehouse required) and submits without a warehouseId', async () => {
    const { fixture, createStorageLocation } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);

    expect(page['isWarehouseScoped']()).toBe(false);

    await page['onSubmit']();

    expect(createStorageLocation).toHaveBeenCalledWith(expect.objectContaining({ warehouseId: undefined, branchId: 'branch-1' }));
    expect(page['savedSuccessfully']()).toBe(true);
  });

  it('requires a warehouse once "Warehouse" is selected, and blocks "Next" until one is chosen', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);
    page['form'].controls.belongsTo.setValue('warehouse');

    expect(page['isWarehouseScoped']()).toBe(true);
    expect(page['warehouseIdError']()).toBeNull();

    page['form'].controls.warehouseId.markAsTouched();
    expect(page['warehouseIdError']()).toBe('Please select a warehouse');

    page['activeTabIndex'].set(1);
    page['goNext']();
    expect(page['activeTabIndex']()).toBe(1);
  });

  it('submits with the selected warehouseId once belongs-to is Warehouse', async () => {
    const { fixture, createStorageLocation } = await setup();
    const page = fixture.componentInstance;
    fillValidForm(page);
    page['form'].controls.belongsTo.setValue('warehouse');
    page['form'].controls.warehouseId.setValue('warehouse-1');

    await page['onSubmit']();

    expect(createStorageLocation).toHaveBeenCalledWith(expect.objectContaining({ warehouseId: 'warehouse-1' }));
  });

  it('loads branch options when an organization is selected', async () => {
    const branchOption = { id: 'branch-1', branchName: 'Chengalpattu Crusher Plant', branchCode: 'CP-001' };
    const { fixture } = await setup(undefined, { listParentBranchOptions: () => of([branchOption]) });
    const page = fixture.componentInstance;

    page['form'].controls.organizationId.setValue('org-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(page['branches']()).toEqual([branchOption]);
  });

  it('loads warehouse options when a branch is selected', async () => {
    const warehouseOption = { id: 'warehouse-1', warehouseCode: 'WH-001', warehouseName: 'Finished Goods Warehouse' };
    const { fixture } = await setup(undefined, { warehouseListActiveByBranch: () => of([warehouseOption]) });
    const page = fixture.componentInstance;

    page['form'].controls.branchId.setValue('branch-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(page['warehouses']()).toEqual([warehouseOption]);
  });

  it('loads parent options scoped to the branch when branch-level, and to the warehouse once warehouse-scoped', async () => {
    const branchParent = { id: 'sl-branch-parent', storageLocationCode: 'SL-000', storageLocationName: 'Open Yard' };
    const warehouseParent = { id: 'sl-warehouse-parent', storageLocationCode: 'SL-010', storageLocationName: 'Rack Area' };
    const { fixture, listActiveByBranch, listActiveByWarehouse } = await setup(undefined, {
      listActiveByBranch: () => of([branchParent]),
      listActiveByWarehouse: () => of([warehouseParent]),
    });
    const page = fixture.componentInstance;

    page['form'].controls.branchId.setValue('branch-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(listActiveByBranch).toHaveBeenCalledWith('branch-1');
    expect(page['parentOptions']()).toEqual([branchParent]);

    page['form'].controls.belongsTo.setValue('warehouse');
    page['form'].controls.warehouseId.setValue('warehouse-1');
    fixture.detectChanges();
    await Promise.resolve();

    expect(listActiveByWarehouse).toHaveBeenCalledWith('warehouse-1');
    expect(page['parentOptions']()).toEqual([warehouseParent]);
  });

  it('rejects a negative capacity value', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['form'].controls.capacity.setValue('-5');
    page['form'].controls.capacity.markAsTouched();

    expect(page['form'].controls.capacity.invalid).toBe(true);
    expect(page['capacityError']()).toBe('Capacity cannot be negative');
  });

  it('opens the confirmation modal only once the form is valid, showing "Branch (direct)" in the summary', async () => {
    const { fixture, createStorageLocation } = await setup();
    const page = fixture.componentInstance;

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(false);
    expect(createStorageLocation).not.toHaveBeenCalled();

    fillValidForm(page);

    page['openConfirmation']();
    expect(page['confirmationOpen']()).toBe(true);
    expect(page['confirmationSummary']().storageStructure).toBe('Branch (direct)');

    await page['confirmAndSubmit']();

    expect(page['confirmationOpen']()).toBe(true);
    expect(page['savedSuccessfully']()).toBe(true);
  });

  it('navigates to the dashboard or the storage location list once the user picks, after a successful save', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await page['goToDashboardAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard']);

    await page['goToListAfterSave']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/storage-locations']);
  });

  it('navigates to the storage location list when the back button is used', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToStorageLocationList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/storage-locations']);
  });

  it('maps a server-side warehouseId field error onto the Storage Structure tab', async () => {
    const errorResponse = new HttpErrorResponse({
      status: 422,
      error: { success: false, message: 'Invalid request', errors: [{ field: 'warehouseId', message: 'This warehouse is inactive' }] },
    });
    const { fixture, createStorageLocation } = await setup();
    createStorageLocation.mockRejectedValueOnce(errorResponse);

    const page = fixture.componentInstance;
    fillValidForm(page);
    page['activeTabIndex'].set(0);

    await page['onSubmit']();

    expect(page['activeTabIndex']()).toBe(1);
    const warehouseIdControl = page['form'].controls.warehouseId;
    expect(warehouseIdControl.hasError('server')).toBe(true);
    expect(warehouseIdControl.getError('server')).toBe('This warehouse is inactive');
  });

  describe('edit mode (/:storageLocationId/edit)', () => {
    const EDIT_DETAIL: StorageLocationEditDetail = {
      id: 'storage-location-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      storageLocationCode: 'SL-001',
      storageLocationName: 'Raw Stone Stockyard',
      storageLocationTypeId: 'STORAGE_LOCATION_TYPE-STOCKYARD',
      inventoryTrackingEnabled: true,
      allowMultipleProducts: false,
      allowNegativeStock: false,
      storageLocationStatus: 'active',
    };

    it('pre-fills the form from the existing branch-level storage location and leaves create untouched', async () => {
      const { fixture, createStorageLocation } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['isEditMode']()).toBe(true);
      expect(page['form'].controls.storageLocationName.value).toBe('Raw Stone Stockyard');
      expect(page['form'].controls.storageLocationCode.value).toBe('SL-001');
      expect(page['form'].controls.belongsTo.value).toBe('branch');
      expect(page['form'].controls.storageLocationStatus.value).toBe('active');

      expect(createStorageLocation).not.toHaveBeenCalled();
    });

    it('sets belongsTo to "warehouse" when editing a warehouse-scoped storage location', async () => {
      const { fixture } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => of({ ...EDIT_DETAIL, warehouseId: 'warehouse-1' }),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['form'].controls.belongsTo.value).toBe('warehouse');
      expect(page['form'].controls.warehouseId.value).toBe('warehouse-1');
    });

    it('calls updateStorageLocation (not createStorageLocation) when submitting in edit mode', async () => {
      const { fixture, createStorageLocation, updateStorageLocation } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      await page['onSubmit']();

      expect(updateStorageLocation).toHaveBeenCalledWith('storage-location-1', expect.objectContaining({ storageLocationCode: 'SL-001' }));
      expect(createStorageLocation).not.toHaveBeenCalled();
      expect(page['savedSuccessfully']()).toBe(true);
    });

    it('sends the chosen status when flipping it to inactive and submitting', async () => {
      const { fixture, updateStorageLocation } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => of(EDIT_DETAIL),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      page['form'].controls.storageLocationStatus.setValue('inactive');
      await page['onSubmit']();

      expect(updateStorageLocation).toHaveBeenCalledWith('storage-location-1', expect.objectContaining({ storageLocationStatus: 'inactive' }));
    });

    it('excludes the record itself from the loaded parent options', async () => {
      const selfAsParent = { id: 'storage-location-1', storageLocationCode: 'SL-001', storageLocationName: 'Raw Stone Stockyard' };
      const otherParent = { id: 'sl-other', storageLocationCode: 'SL-002', storageLocationName: '10 MM Aggregate' };
      const { fixture } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => of(EDIT_DETAIL),
        listActiveByBranch: () => of([selfAsParent, otherParent]),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['parentOptions']().map((option) => option.id)).toEqual(['sl-other']);
    });

    it('shows a load error when no storage location is found to edit', async () => {
      const { fixture } = await setup(undefined, { storageLocationIdParam: 'storage-location-1', getStorageLocationForEdit: () => of(null) });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['serverError']()).toBe('No storage location was found to edit.');
    });

    it('shows an error without throwing when the edit fetch fails', async () => {
      const { fixture } = await setup(undefined, {
        storageLocationIdParam: 'storage-location-1',
        getStorageLocationForEdit: () => throwError(() => new HttpErrorResponse({ status: 500, error: { success: false, message: 'Server error' } })),
      });
      const page = fixture.componentInstance;
      await page['editModeReady'];
      fixture.detectChanges();

      expect(page['serverError']()).toBeTruthy();
      expect(page['loadingEditDetail']()).toBe(false);
    });
  });
});
