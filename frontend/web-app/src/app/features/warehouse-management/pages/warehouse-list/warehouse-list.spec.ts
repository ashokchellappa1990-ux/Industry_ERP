import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import type { WarehouseListItem, WarehouseListQuery, WarehouseListResult } from '../../../../shared/models/warehouse.model';
import { WarehouseListPage } from './warehouse-list';

function makeWarehouse(overrides: Partial<WarehouseListItem> = {}): WarehouseListItem {
  return {
    id: 'warehouse-1',
    warehouseCode: 'WH-001',
    warehouseName: 'Finished Goods Warehouse',
    organizationId: 'org-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    branchId: 'branch-1',
    branchName: 'Chennai Manufacturing Plant',
    warehouseTypeName: 'Finished Goods',
    city: 'Chennai',
    isDefault: true,
    warehouseStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('WarehouseListPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function setup(result: WarehouseListResult = { items: [makeWarehouse()], totalCount: 1 }) {
    const listWarehouses = vi.fn((_query: WarehouseListQuery) => of(result));
    const getSummaryCounts = vi.fn(() => of({ total: 1, active: 1, inactive: 0 }));

    await TestBed.configureTestingModule({
      imports: [WarehouseListPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WarehouseService, useValue: { listWarehouses, getSummaryCounts } },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([]) } },
        { provide: PlatformService, useValue: { getMasters: () => of([]) } },
        { provide: PermissionService, useValue: { can: () => true, waitUntilReady: () => Promise.resolve() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(WarehouseListPage);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    fixture.detectChanges();

    return { fixture, listWarehouses, getSummaryCounts };
  }

  it('loads warehouses and summary counts on init', async () => {
    const { fixture, listWarehouses, getSummaryCounts } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['items']()).toHaveLength(1);
    expect(page['items']()[0].warehouseCode).toBe('WH-001');
    expect(page['summaryTotal']()).toBe(1);
    expect(page['summaryActive']()).toBe(1);
    expect(listWarehouses).toHaveBeenCalledTimes(1);
    expect(getSummaryCounts).toHaveBeenCalledTimes(1);
  });

  it('renders the table column headers even with no warehouses', async () => {
    const { fixture } = await setup({ items: [], totalCount: 0 });
    const headerCells = fixture.nativeElement.querySelectorAll('.org-list-table__header-cell');

    expect(headerCells.length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.org-list-table__empty')).toBeTruthy();
  });

  it('debounces search input before refetching from the server', async () => {
    const { fixture, listWarehouses } = await setup();
    const page = fixture.componentInstance;

    page['onSearchTermChange']('finished goods');
    expect(listWarehouses).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(250);
    expect(listWarehouses).toHaveBeenCalledTimes(2);
    expect(listWarehouses.mock.calls[1]![0]!.filters.search).toBe('finished goods');
    expect(page['currentPage']()).toBe(1);
  });

  it('toggles the minimal expanded row on click, with no extra fetch', async () => {
    const { fixture, listWarehouses } = await setup();
    const page = fixture.componentInstance;

    expect(page['expandedId']()).toBeNull();
    page['toggleExpanded']('warehouse-1');
    expect(page['expandedId']()).toBe('warehouse-1');
    expect(listWarehouses).toHaveBeenCalledTimes(1);

    page['toggleExpanded']('warehouse-1');
    expect(page['expandedId']()).toBeNull();
  });

  it('navigates to create, edit and view pages', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToCreateWarehouse']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses/create']);

    await fixture.componentInstance['goToEditWarehouse']('warehouse-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses', 'warehouse-1', 'edit']);

    await fixture.componentInstance['goToViewWarehouse']('warehouse-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/warehouses', 'warehouse-1', 'view']);
  });

  it('sorts by a column and toggles direction on repeated clicks, refetching each time', async () => {
    const { fixture, listWarehouses } = await setup();
    const page = fixture.componentInstance;
    const codeColumn = page['columns'].find((c) => c.key === 'warehouseCode')!;

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listWarehouses).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'warehouseCode', sortDirection: 'asc' }));

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listWarehouses).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'warehouseCode', sortDirection: 'desc' }));
  });

  it('paginates by fetching the next/previous page from the server', async () => {
    const { fixture, listWarehouses } = await setup({ items: [makeWarehouse()], totalCount: 30 });
    const page = fixture.componentInstance;

    await vi.advanceTimersByTimeAsync(250);

    page['goToNextPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(2);
    expect(listWarehouses).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));

    page['goToPreviousPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(1);
  });

  it('applies preferences via the draft-then-commit pattern, refetching only on a page-size change', async () => {
    const { fixture, listWarehouses } = await setup();
    const page = fixture.componentInstance;

    page['openPreferences']();
    page['toggleDraftColumn']('city', false);
    page['draftWrapLines'].set(true);

    expect(page['columnVisibility']()['city']).toBe(true);

    page['applyPreferences']();
    await vi.advanceTimersByTimeAsync(250);

    expect(page['columnVisibility']()['city']).toBe(false);
    expect(page['wrapLines']()).toBe(true);
    expect(page['visibleColumns']().some((c) => c.key === 'city')).toBe(false);
    expect(listWarehouses).toHaveBeenCalledTimes(1);
  });

  it('builds a property filter chip through the two-step filter panel and can remove it', async () => {
    const { fixture, listWarehouses } = await setup();
    const page = fixture.componentInstance;

    page['openFilterPanel']();
    page['pickFilterProperty']('warehouseStatus');
    page['pickFilterValue']({ value: 'inactive', label: 'Inactive' });
    await vi.advanceTimersByTimeAsync(250);

    expect(page['propertyFilters']()).toHaveLength(1);
    expect(listWarehouses).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ warehouseStatus: 'inactive' }) }));

    page['removePropertyFilter']('warehouseStatus');
    await vi.advanceTimersByTimeAsync(250);
    expect(page['propertyFilters']()).toHaveLength(0);
  });

  it('opens the filter panel on search focus, and closes it on an outside click', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['onSearchFocus']();
    expect(page['filterPanelOpen']()).toBe(true);

    page['onDocumentClick']({ target: document.body } as unknown as MouseEvent);
    expect(page['filterPanelOpen']()).toBe(false);
  });

  it('exports the currently filtered warehouses as a CSV download, fetched in full for export', async () => {
    const { fixture, listWarehouses } = await setup({ items: [makeWarehouse()], totalCount: 1 });
    const page = fixture.componentInstance;

    const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await page['exportToCsv']();

    expect(listWarehouses).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 1 }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] as [Blob];
    expect(blob.type).toContain('text/csv');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
