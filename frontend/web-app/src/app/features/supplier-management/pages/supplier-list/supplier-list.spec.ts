import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import type { SupplierListItem, SupplierListQuery, SupplierListResult } from '../../../../shared/models/supplier.model';
import { SupplierListPage } from './supplier-list';

function makeSupplier(overrides: Partial<SupplierListItem> = {}): SupplierListItem {
  return {
    id: 'supplier-1',
    supplierCode: 'ACME-001',
    supplierName: 'Acme Minerals',
    displayName: null,
    organizationId: 'org-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchId: null,
    branchName: null,
    supplierTypeName: 'Raw Material',
    countryName: 'India',
    stateName: 'Tamil Nadu',
    district: null,
    city: 'Chennai',
    contactPerson: 'Ravi Shankar',
    mobileNumber: '+919876512345',
    supplierStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('SupplierListPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function setup(result: SupplierListResult = { items: [makeSupplier()], totalCount: 1 }) {
    const listSuppliers = vi.fn((_query: SupplierListQuery) => of(result));
    const getSummaryCounts = vi.fn(() => of({ total: 1, active: 1, inactive: 0 }));

    await TestBed.configureTestingModule({
      imports: [SupplierListPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SupplierService, useValue: { listSuppliers, getSummaryCounts } },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([]) } },
        { provide: PlatformService, useValue: { getMasters: () => of([]) } },
        { provide: PermissionService, useValue: { can: () => true, waitUntilReady: () => Promise.resolve() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SupplierListPage);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    fixture.detectChanges();

    return { fixture, listSuppliers, getSummaryCounts };
  }

  it('loads suppliers and summary counts on init', async () => {
    const { fixture, listSuppliers, getSummaryCounts } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['items']()).toHaveLength(1);
    expect(page['items']()[0].supplierCode).toBe('ACME-001');
    expect(page['summaryTotal']()).toBe(1);
    expect(page['summaryActive']()).toBe(1);
    expect(listSuppliers).toHaveBeenCalledTimes(1);
    expect(getSummaryCounts).toHaveBeenCalledTimes(1);
  });

  it('renders the table column headers even with no suppliers', async () => {
    const { fixture } = await setup({ items: [], totalCount: 0 });
    const headerCells = fixture.nativeElement.querySelectorAll('.org-list-table__header-cell');

    expect(headerCells.length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.org-list-table__empty')).toBeTruthy();
  });

  it('shows "Whole Organization" for a supplier with no specific branch', async () => {
    const { fixture } = await setup({ items: [makeSupplier({ branchId: null, branchName: null })], totalCount: 1 });
    const page = fixture.componentInstance;

    expect(page['cellValue'](page['items']()[0], 'branchName')).toBe('Whole Organization');
  });

  it('debounces search input before refetching from the server', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;

    page['onSearchTermChange']('acme');
    expect(listSuppliers).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(250);
    expect(listSuppliers).toHaveBeenCalledTimes(2);
    expect(listSuppliers.mock.calls[1]![0]!.filters.search).toBe('acme');
    expect(page['currentPage']()).toBe(1);
  });

  it('toggles the minimal expanded row on click, with no extra fetch', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;

    expect(page['expandedId']()).toBeNull();
    page['toggleExpanded']('supplier-1');
    expect(page['expandedId']()).toBe('supplier-1');
    expect(listSuppliers).toHaveBeenCalledTimes(1);

    page['toggleExpanded']('supplier-1');
    expect(page['expandedId']()).toBeNull();
  });

  it('navigates to create, edit and view pages', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToCreateSupplier']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers/create']);

    await fixture.componentInstance['goToEditSupplier']('supplier-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers', 'supplier-1', 'edit']);

    await fixture.componentInstance['goToViewSupplier']('supplier-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers', 'supplier-1', 'view']);
  });

  it('sorts by a column and toggles direction on repeated clicks, refetching each time', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;
    const codeColumn = page['columns'].find((c) => c.key === 'supplierCode')!;

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'supplierCode', sortDirection: 'asc' }));

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'supplierCode', sortDirection: 'desc' }));
  });

  it('ignores clicks on a non-sortable column', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;
    const districtColumn = page['columns'].find((c) => c.key === 'district')!;
    expect(districtColumn.sortable).toBe(false);

    page['toggleSort'](districtColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listSuppliers).toHaveBeenCalledTimes(1);
  });

  it('paginates by fetching the next/previous page from the server', async () => {
    // 30 > the default page size (25), so there are genuinely 2 pages to paginate across.
    const { fixture, listSuppliers } = await setup({ items: [makeSupplier()], totalCount: 30 });
    const page = fixture.componentInstance;

    await vi.advanceTimersByTimeAsync(250);

    page['goToNextPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(2);
    expect(listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));

    page['goToPreviousPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(1);
  });

  it('applies preferences via the draft-then-commit pattern, refetching only on a page-size change', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;

    page['openPreferences']();
    page['toggleDraftColumn']('mobileNumber', false);
    page['draftWrapLines'].set(true);

    expect(page['columnVisibility']()['mobileNumber']).toBe(true);

    page['applyPreferences']();
    await vi.advanceTimersByTimeAsync(250);

    expect(page['columnVisibility']()['mobileNumber']).toBe(false);
    expect(page['wrapLines']()).toBe(true);
    expect(page['visibleColumns']().some((c) => c.key === 'mobileNumber')).toBe(false);
    // Page size was unchanged, so no second server round-trip was needed.
    expect(listSuppliers).toHaveBeenCalledTimes(1);
  });

  it('builds a property filter chip through the two-step filter panel and can remove it', async () => {
    const { fixture, listSuppliers } = await setup();
    const page = fixture.componentInstance;

    page['openFilterPanel']();
    page['pickFilterProperty']('supplierScope');
    page['pickFilterValue']({ value: 'branch', label: 'Specific Branch' });
    await vi.advanceTimersByTimeAsync(250);

    expect(page['propertyFilters']()).toHaveLength(1);
    expect(listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ supplierScope: 'branch' }) }));

    page['removePropertyFilter']('supplierScope');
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

  it('exports the currently filtered suppliers as a CSV download, fetched in full for export', async () => {
    const { fixture, listSuppliers } = await setup({ items: [makeSupplier()], totalCount: 1 });
    const page = fixture.componentInstance;

    const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await page['exportToCsv']();

    expect(listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 1 }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] as [Blob];
    expect(blob.type).toContain('text/csv');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
