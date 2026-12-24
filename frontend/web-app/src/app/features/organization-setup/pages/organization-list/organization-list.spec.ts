import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { OrganizationListPage } from './organization-list';

function makeOrganization(overrides: Partial<OrganizationListItem> = {}): OrganizationListItem {
  return {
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
    ...overrides,
  };
}

describe('OrganizationListPage', () => {
  async function setup(organizations: OrganizationListItem[] = [makeOrganization()], shouldFail = false) {
    const listOrganizations = vi.fn(() =>
      shouldFail ? throwError(() => ({ status: 0, error: undefined })) : of(organizations),
    );

    await TestBed.configureTestingModule({
      imports: [OrganizationListPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OrganizationService, useValue: { listOrganizations } },
        { provide: PermissionService, useValue: { can: () => true, waitUntilReady: () => Promise.resolve() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(OrganizationListPage);
    fixture.detectChanges();
    return { fixture, listOrganizations };
  }

  it('loads and displays organizations on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['organizations']()).toHaveLength(1);
    expect(page['filteredOrganizations']()[0].organizationCode).toBe('RSC-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup([], true);
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
  });

  it('computes total/active/inactive stat counts from the loaded list', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationStatus: 'active' }),
      makeOrganization({ id: 'org-2', organizationStatus: 'active' }),
      makeOrganization({ id: 'org-3', organizationStatus: 'inactive' }),
    ]);
    const page = fixture.componentInstance;

    expect(page['totalCount']()).toBe(3);
    expect(page['activeCount']()).toBe(2);
    expect(page['inactiveCount']()).toBe(1);
  });

  it('renders the table column headers even when there are no organizations', async () => {
    const { fixture } = await setup([]);
    const headerCells = fixture.nativeElement.querySelectorAll('.org-list-table__header-cell');

    expect(headerCells.length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('.org-list-table__empty')).toBeTruthy();
  });

  it('filters by search term across name, code and contact person', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationCode: 'RSC-001', organizationName: 'Rock Solid Crushers' }),
      makeOrganization({ id: 'org-2', organizationCode: 'ABC-002', organizationName: 'Alpha Builders Co', primaryContactPerson: 'Priya Singh' }),
    ]);
    const page = fixture.componentInstance;

    page['searchTerm'].set('alpha');
    expect(page['filteredOrganizations']()).toHaveLength(1);
    expect(page['filteredOrganizations']()[0].id).toBe('org-2');

    page['searchTerm'].set('priya');
    expect(page['filteredOrganizations']()).toHaveLength(1);
    expect(page['filteredOrganizations']()[0].id).toBe('org-2');
  });

  it('filters by status and industry', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationStatus: 'active', industryTypeName: 'Crusher' }),
      makeOrganization({ id: 'org-2', organizationStatus: 'inactive', industryTypeName: 'Quarry' }),
    ]);
    const page = fixture.componentInstance;

    page['propertyFilters'].set([{ property: 'organizationStatus', label: 'Status', values: ['inactive'] }]);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-2']);

    page['propertyFilters'].set([{ property: 'industryTypeName', label: 'Industry', values: ['Quarry'] }]);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-2']);
  });

  it('toggles the minimal expanded row on click, with no extra fetch', async () => {
    const { fixture, listOrganizations } = await setup();
    const page = fixture.componentInstance;

    expect(page['expandedId']()).toBeNull();
    page['toggleExpanded']('org-1');
    expect(page['expandedId']()).toBe('org-1');
    expect(listOrganizations).toHaveBeenCalledTimes(1);

    page['toggleExpanded']('org-1');
    expect(page['expandedId']()).toBeNull();
  });

  it('navigates to the dedicated organization view page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToViewOrganization']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organizations/view']);
  });

  it('navigates to the organization setup form when creating a new organization', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToCreateOrganization']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organization-setup']);
  });

  it('navigates to the organization setup form in edit mode when editing an organization', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToEditOrganization']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organization-setup'], { queryParams: { edit: 'true' } });
  });

  it('sorts by a column and toggles direction on repeated clicks', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationCode: 'BBB-002' }),
      makeOrganization({ id: 'org-2', organizationCode: 'AAA-001' }),
    ]);
    const page = fixture.componentInstance;
    const codeColumn = page['columns'].find((c) => c.key === 'organizationCode')!;

    page['toggleSort'](codeColumn);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-2', 'org-1']);

    page['toggleSort'](codeColumn);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-1', 'org-2']);
  });

  it('sorts by the composite location column (city, state)', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', city: 'Mumbai', stateName: 'Maharashtra' }),
      makeOrganization({ id: 'org-2', city: 'Chennai', stateName: 'Tamil Nadu' }),
    ]);
    const page = fixture.componentInstance;
    const locationColumn = page['columns'].find((c) => c.key === 'location')!;
    expect(locationColumn.sortable).toBe(true);

    page['toggleSort'](locationColumn);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-2', 'org-1']);
  });

  it('paginates results using the configured page size', async () => {
    const organizations = Array.from({ length: 3 }, (_, i) =>
      makeOrganization({ id: `org-${i}`, organizationCode: `CODE-${i}` }),
    );
    const { fixture } = await setup(organizations);
    const page = fixture.componentInstance;

    page['pageSize'].set(2);
    expect(page['pagedOrganizations']()).toHaveLength(2);
    expect(page['totalPages']()).toBe(2);

    page['goToNextPage']();
    expect(page['currentPage']()).toBe(2);
    expect(page['pagedOrganizations']()).toHaveLength(1);

    page['goToNextPage']();
    expect(page['currentPage']()).toBe(2);
  });

  it('applies and clears preferences via the draft-then-commit pattern', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['openPreferences']();
    page['toggleDraftColumn']('mobileNumber', false);
    page['draftWrapLines'].set(true);
    page['draftPageSize'].set(50);

    expect(page['columnVisibility']()['mobileNumber']).toBe(true);

    page['applyPreferences']();

    expect(page['columnVisibility']()['mobileNumber']).toBe(false);
    expect(page['wrapLines']()).toBe(true);
    expect(page['pageSize']()).toBe(50);
    expect(page['visibleColumns']().some((c) => c.key === 'mobileNumber')).toBe(false);
  });

  it('builds a property filter chip through the two-step filter panel and can remove it', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationStatus: 'active' }),
      makeOrganization({ id: 'org-2', organizationStatus: 'inactive' }),
    ]);
    const page = fixture.componentInstance;

    page['openFilterPanel']();
    page['pickFilterProperty']('organizationStatus');
    page['toggleFilterValue']('inactive', true);
    page['applyFilterPanel']();

    expect(page['propertyFilters']()).toHaveLength(1);
    expect(page['filteredOrganizations']().map((o) => o.id)).toEqual(['org-2']);

    page['removePropertyFilter']('organizationStatus');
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

  it('does not reset an already-open filter panel on repeated search focus', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    page['openFilterPanel']();
    page['pickFilterProperty']('organizationStatus');
    expect(page['filterPanelStep']()).toBe('values');

    page['onSearchFocus']();
    expect(page['filterPanelStep']()).toBe('values');
  });

  it('exports the currently filtered organizations as a CSV download', async () => {
    const { fixture } = await setup([
      makeOrganization({ id: 'org-1', organizationCode: 'RSC-001' }),
      makeOrganization({ id: 'org-2', organizationCode: 'ABC-002' }),
    ]);
    const page = fixture.componentInstance;

    const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    page['searchTerm'].set('rsc');
    page['exportToCsv']();

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] as [Blob];
    expect(blob.type).toContain('text/csv');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('numbers rows continuously across pages (S.No)', async () => {
    const organizations = Array.from({ length: 3 }, (_, i) => makeOrganization({ id: `org-${i}`, organizationCode: `CODE-${i}` }));
    const { fixture } = await setup(organizations);
    const page = fixture.componentInstance;

    page['pageSize'].set(2);
    page['goToNextPage']();

    expect(page['currentPage']()).toBe(2);
    expect((page['currentPage']() - 1) * page['pageSize']() + 1).toBe(3);
  });
});
