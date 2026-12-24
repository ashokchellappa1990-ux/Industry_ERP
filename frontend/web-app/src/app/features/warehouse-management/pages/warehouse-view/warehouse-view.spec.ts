import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import type { WarehouseViewDetail } from '../../../../shared/models/warehouse.model';
import { WarehouseViewPage } from './warehouse-view';

function makeViewDetail(overrides: Partial<WarehouseViewDetail> = {}): WarehouseViewDetail {
  return {
    id: 'warehouse-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchName: 'Chennai Head Office',
    branchCode: 'HO-001',
    warehouseCode: 'WH-001',
    warehouseName: 'Finished Goods Warehouse',
    warehouseTypeName: 'Finished Goods',
    warehouseDescription: null,
    isDefault: true,
    addresses: [
      {
        addressLine1: 'Plot 1, Industrial Area',
        addressLine2: null,
        countryName: 'India',
        stateName: 'Tamil Nadu',
        district: null,
        city: 'Chennai',
        postalCode: '600001',
        isPrimary: true,
      },
    ],
    contacts: [],
    storageLocationTrackingEnabled: true,
    allowMultipleProducts: true,
    allowNegativeStock: false,
    capacity: null,
    capacityUomName: null,
    storageLocationCount: 0,
    warehouseStatus: 'active',
    remarks: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('WarehouseViewPage', () => {
  async function setup(getWarehouseForView: () => unknown = () => of(makeViewDetail()), warehouseId: string | null = 'warehouse-1') {
    await TestBed.configureTestingModule({
      imports: [WarehouseViewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(warehouseId ? { warehouseId } : {}) } } },
        { provide: WarehouseService, useValue: { getWarehouseForView: vi.fn(getWarehouseForView) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(WarehouseViewPage);
    fixture.detectChanges();
    return { fixture };
  }

  it('fetches and displays the fully-resolved warehouse detail on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['detail']()?.warehouseCode).toBe('WH-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup(() => throwError(() => ({ status: 0, error: undefined })));
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(page['detail']()).toBeNull();
  });

  it('shows a load error without calling the service when no warehouseId route param is present', async () => {
    const getWarehouseForView = vi.fn(() => of(makeViewDetail()));
    const { fixture } = await setup(getWarehouseForView, null);
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(getWarehouseForView).not.toHaveBeenCalled();
  });

  it('shows the configured capacity and contact details when present', async () => {
    const { fixture } = await setup(() =>
      of(
        makeViewDetail({
          contacts: [{ contactPerson: 'Ashok Kumar', mobileNumber: '+919876500022', email: null, landlineNumber: null, isPrimary: true }],
          capacity: 500,
          capacityUomName: 'MT',
        }),
      ),
    );

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Ashok Kumar');
    expect(html).toContain('500');
    expect(html).toContain('MT');
  });

  it('shows a hint when no contact details were recorded', async () => {
    const { fixture } = await setup();

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('No contact details were recorded for this warehouse.');
  });

  it('navigates back to the warehouse list page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses']);
  });

  it('navigates to the edit page for this warehouse', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToEdit']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses', 'warehouse-1', 'edit']);
  });
});
