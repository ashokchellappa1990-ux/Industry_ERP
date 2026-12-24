import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PlatformService } from '../../../../core/services/platform.service';
import type { BranchListItem, BranchListQuery, BranchListResult } from '../../../../shared/models/branch.model';
import { BranchListPage } from './branch-list';

function makeBranch(overrides: Partial<BranchListItem> = {}): BranchListItem {
  return {
    id: 'branch-1',
    branchCode: 'HO-01',
    branchName: 'Chennai Head Office',
    displayName: null,
    organizationId: 'org-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchEntityTypeName: 'Head Office',
    countryName: 'India',
    stateName: 'Tamil Nadu',
    district: null,
    city: 'Chennai',
    contactPerson: 'Ravi Shankar',
    mobileNumber: '+919876512345',
    isPrimaryBranch: true,
    branchStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('BranchListPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function setup(result: BranchListResult = { items: [makeBranch()], totalCount: 1 }) {
    const listBranches = vi.fn((_query: BranchListQuery) => of(result));
    const getSummaryCounts = vi.fn(() => of({ total: 1, active: 1, inactive: 0 }));

    await TestBed.configureTestingModule({
      imports: [BranchListPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: BranchService, useValue: { listBranches, getSummaryCounts } },
        { provide: OrganizationService, useValue: { listOrganizations: () => of([]) } },
        { provide: PlatformService, useValue: { getMasters: () => of([]) } },
        { provide: PermissionService, useValue: { can: () => true, waitUntilReady: () => Promise.resolve() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(BranchListPage);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(250);
    fixture.detectChanges();

    return { fixture, listBranches, getSummaryCounts };
  }

  it('loads branches and summary counts on init', async () => {
    const { fixture, listBranches, getSummaryCounts } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['items']()).toHaveLength(1);
    expect(page['items']()[0].branchCode).toBe('HO-01');
    expect(page['summaryTotal']()).toBe(1);
    expect(page['summaryActive']()).toBe(1);
    expect(listBranches).toHaveBeenCalledTimes(1);
    expect(getSummaryCounts).toHaveBeenCalledTimes(1);
  });

  it('renders the table column headers even with no branches', async () => {
    const { fixture } = await setup({ items: [], totalCount: 0 });
    const headerCells = fixture.nativeElement.querySelectorAll('.org-list-table__header-cell');

    expect(headerCells.length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.org-list-table__empty')).toBeTruthy();
  });

  it('debounces search input before refetching from the server', async () => {
    const { fixture, listBranches } = await setup();
    const page = fixture.componentInstance;

    page['onSearchTermChange']('head office');
    expect(listBranches).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(250);
    expect(listBranches).toHaveBeenCalledTimes(2);
    expect(listBranches.mock.calls[1]![0]!.filters.search).toBe('head office');
    expect(page['currentPage']()).toBe(1);
  });

  it('toggles the minimal expanded row on click, with no extra fetch', async () => {
    const { fixture, listBranches } = await setup();
    const page = fixture.componentInstance;

    expect(page['expandedId']()).toBeNull();
    page['toggleExpanded']('branch-1');
    expect(page['expandedId']()).toBe('branch-1');
    expect(listBranches).toHaveBeenCalledTimes(1);

    page['toggleExpanded']('branch-1');
    expect(page['expandedId']()).toBeNull();
  });

  it('navigates to create, edit and view pages', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToCreateBranch']();
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches/create']);

    await fixture.componentInstance['goToEditBranch']('branch-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches', 'branch-1', 'edit']);

    await fixture.componentInstance['goToViewBranch']('branch-1');
    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches', 'branch-1', 'view']);
  });

  it('sorts by a column and toggles direction on repeated clicks, refetching each time', async () => {
    const { fixture, listBranches } = await setup();
    const page = fixture.componentInstance;
    const codeColumn = page['columns'].find((c) => c.key === 'branchCode')!;

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listBranches).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'branchCode', sortDirection: 'asc' }));

    page['toggleSort'](codeColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listBranches).toHaveBeenLastCalledWith(expect.objectContaining({ sortColumn: 'branchCode', sortDirection: 'desc' }));
  });

  it('ignores clicks on a non-sortable column', async () => {
    const { fixture, listBranches } = await setup();
    const page = fixture.componentInstance;
    const districtColumn = page['columns'].find((c) => c.key === 'district')!;
    expect(districtColumn.sortable).toBe(false);

    page['toggleSort'](districtColumn);
    await vi.advanceTimersByTimeAsync(250);
    expect(listBranches).toHaveBeenCalledTimes(1);
  });

  it('paginates by fetching the next/previous page from the server', async () => {
    // 30 > the default page size (25), so there are genuinely 2 pages to paginate across.
    const { fixture, listBranches } = await setup({ items: [makeBranch()], totalCount: 30 });
    const page = fixture.componentInstance;

    // Let the initial (debounced) load complete first, so totalCount/totalPages reflect the
    // server response - otherwise totalPages still defaults to 1 and "Next" has nowhere to go.
    await vi.advanceTimersByTimeAsync(250);

    page['goToNextPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(2);
    expect(listBranches).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));

    page['goToPreviousPage']();
    await vi.advanceTimersByTimeAsync(250);
    expect(page['currentPage']()).toBe(1);
  });

  it('applies preferences via the draft-then-commit pattern, refetching only on a page-size change', async () => {
    const { fixture, listBranches } = await setup();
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
    expect(listBranches).toHaveBeenCalledTimes(1);
  });

  it('builds a property filter chip through the two-step filter panel and can remove it', async () => {
    const { fixture, listBranches } = await setup();
    const page = fixture.componentInstance;

    page['openFilterPanel']();
    page['pickFilterProperty']('branchStatus');
    page['pickFilterValue']({ value: 'inactive', label: 'Inactive' });
    await vi.advanceTimersByTimeAsync(250);

    expect(page['propertyFilters']()).toHaveLength(1);
    expect(listBranches).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ branchStatus: 'inactive' }) }));

    page['removePropertyFilter']('branchStatus');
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

  it('exports the currently filtered branches as a CSV download, fetched in full for export', async () => {
    const { fixture, listBranches } = await setup({ items: [makeBranch()], totalCount: 1 });
    const page = fixture.componentInstance;

    const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await page['exportToCsv']();

    expect(listBranches).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 1 }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] as [Blob];
    expect(blob.type).toContain('text/csv');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
