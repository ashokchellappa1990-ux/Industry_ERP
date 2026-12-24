import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import type { StorageLocationViewDetail } from '../../../../shared/models/storage-location.model';
import { StorageLocationViewPage } from './storage-location-view';

function makeViewDetail(overrides: Partial<StorageLocationViewDetail> = {}): StorageLocationViewDetail {
  return {
    id: 'storage-location-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchName: 'Chengalpattu Crusher Plant',
    branchCode: 'CP-001',
    warehouseName: null,
    storageLocationCode: 'SL-001',
    storageLocationName: 'Raw Stone Stockyard',
    storageLocationTypeName: 'Stockyard',
    description: null,
    parentStorageLocationName: null,
    capacity: null,
    capacityUomName: null,
    inventoryTrackingEnabled: true,
    allowMultipleProducts: false,
    allowNegativeStock: false,
    storageLocationStatus: 'active',
    remarks: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('StorageLocationViewPage', () => {
  async function setup(
    getStorageLocationForView: () => unknown = () => of(makeViewDetail()),
    storageLocationId: string | null = 'storage-location-1',
  ) {
    await TestBed.configureTestingModule({
      imports: [StorageLocationViewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(storageLocationId ? { storageLocationId } : {}) } } },
        { provide: StorageLocationService, useValue: { getStorageLocationForView: vi.fn(getStorageLocationForView) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(StorageLocationViewPage);
    fixture.detectChanges();
    return { fixture };
  }

  it('fetches and displays the fully-resolved storage location detail on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['detail']()?.storageLocationCode).toBe('SL-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup(() => throwError(() => ({ status: 0, error: undefined })));
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(page['detail']()).toBeNull();
  });

  it('shows a load error without calling the service when no storageLocationId route param is present', async () => {
    const getStorageLocationForView = vi.fn(() => of(makeViewDetail()));
    const { fixture } = await setup(getStorageLocationForView, null);
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(getStorageLocationForView).not.toHaveBeenCalled();
  });

  it('shows "Branch (direct)" for a branch-level storage location with no warehouse', async () => {
    const { fixture } = await setup();

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Branch (direct)');
  });

  it('shows the warehouse name, parent location and capacity for a warehouse-level storage location', async () => {
    const { fixture } = await setup(() =>
      of(
        makeViewDetail({
          warehouseName: 'Finished Goods Warehouse',
          parentStorageLocationName: 'Rack Area A',
          capacity: 50,
          capacityUomName: 'NOS',
        }),
      ),
    );

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Finished Goods Warehouse');
    expect(html).toContain('Rack Area A');
    expect(html).toContain('50');
    expect(html).toContain('NOS');
  });

  it('navigates back to the storage location list page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/storage-locations']);
  });

  it('navigates to the edit page for this storage location', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToEdit']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/storage-locations', 'storage-location-1', 'edit']);
  });
});
