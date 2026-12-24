import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { readStoredColumnVisibility, writeStoredColumnVisibility } from '../../../../shared/utilities/list-preferences.util';

interface FilterOption {
  value: string;
  label: string;
}

interface ColumnDef {
  key: string;
  label: string;
  sortable: boolean;
  width: string;
}

type FilterableProperty = 'organizationStatus' | 'industryTypeName' | 'createdAt';

interface PropertyFilter {
  property: FilterableProperty;
  label: string;
  values: string[];
}

interface DateRangeFilter {
  from: string;
  to: string;
}

const STATUS_OPTIONS: FilterOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

// Order here drives both the header row and every data row - hiding a column (via Preferences)
// just filters this list down, it does not change column identity or sort keys.
const COLUMNS: ColumnDef[] = [
  { key: 'organizationCode', label: 'Code', sortable: true, width: '110px' },
  { key: 'organizationName', label: 'Organization', sortable: true, width: '1.4fr' },
  { key: 'organizationTypeName', label: 'Type', sortable: true, width: '1fr' },
  { key: 'industryTypeName', label: 'Industry', sortable: true, width: '1fr' },
  { key: 'primaryContactPerson', label: 'Contact Person', sortable: true, width: '1fr' },
  { key: 'mobileNumber', label: 'Mobile Number', sortable: true, width: '1fr' },
  { key: 'location', label: 'Location', sortable: true, width: '1fr' },
  { key: 'organizationStatus', label: 'Status', sortable: true, width: '100px' },
  { key: 'createdAt', label: 'Created', sortable: true, width: '110px' },
];

// Hidden until the user turns them on from Preferences - these are the columns least needed at a
// glance, so the table starts narrower and less cluttered.
const DEFAULT_HIDDEN_COLUMNS = ['primaryContactPerson', 'mobileNumber'];

const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.organization';

const FILTERABLE_PROPERTIES: { key: FilterableProperty; label: string }[] = [
  { key: 'organizationStatus', label: 'Status' },
  { key: 'industryTypeName', label: 'Industry' },
  { key: 'createdAt', label: 'Created Date' },
];

@Component({
  selector: 'app-organization-list-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent, HoverCardPositionDirective],
  templateUrl: './organization-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationListPage {
  private readonly organizationService = inject(OrganizationService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);

  // Create Organization is deliberately never permission-gated on the frontend - a brand-new
  // user with zero organization memberships has zero permissions anywhere, and must still be
  // able to create their first organization (the backend's createOrganization is ungated for the
  // same reason).
  protected readonly canEdit = computed(() => this.permissionService.can('ORGANIZATION', 'EDIT'));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly columns = COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly filterableProperties = FILTERABLE_PROPERTIES;

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly searchTerm = signal('');
  protected readonly propertyFilters = signal<PropertyFilter[]>([]);
  // Row click reveals a minimal inline peek (fields already on hand from the list), with no
  // extra fetch and no section styling - the full, fully-resolved detail lives on its own page
  // (see goToViewOrganization), reached via the row's "View" button.
  protected readonly expandedId = signal<string | null>(null);

  protected readonly sortKey = signal<string>('createdAt');
  protected readonly sortDirection = signal<'asc' | 'desc'>('desc');

  protected readonly columnVisibility = signal<Record<string, boolean>>(
    readStoredColumnVisibility(
      COLUMN_VISIBILITY_STORAGE_KEY,
      Object.fromEntries(COLUMNS.map((column) => [column.key, !DEFAULT_HIDDEN_COLUMNS.includes(column.key)])),
    ),
  );
  protected readonly wrapLines = signal(false);
  protected readonly stripedRows = signal(false);
  protected readonly pageSize = signal<number>(PAGE_SIZE_OPTIONS[1]);
  protected readonly currentPage = signal(1);

  protected readonly preferencesOpen = signal(false);
  protected readonly draftColumnVisibility = signal<Record<string, boolean>>({});
  protected readonly draftWrapLines = signal(false);
  protected readonly draftStripedRows = signal(false);
  protected readonly draftPageSize = signal<number>(PAGE_SIZE_OPTIONS[1]);

  protected readonly filterPanelOpen = signal(false);
  protected readonly filterPanelAnchor = signal<'search' | 'button'>('button');
  protected readonly filterPanelStep = signal<'property' | 'values' | 'dateRange'>('property');
  protected readonly filterPanelProperty = signal<FilterableProperty | null>(null);
  protected readonly filterPanelSelectedValues = signal<Set<string>>(new Set());
  protected readonly filterPanelDateFrom = signal('');
  protected readonly filterPanelDateTo = signal('');
  protected readonly dateRangeFilter = signal<DateRangeFilter | null>(null);

  protected readonly industryOptions = computed<FilterOption[]>(() => {
    const names = new Set(this.organizations().map((org) => org.industryTypeName));
    return [...names].sort().map((name) => ({ value: name, label: name }));
  });

  // Real counts straight from the loaded list - no "Pending Approval" card, since no such
  // organization status exists in the schema (only active/inactive).
  protected readonly totalCount = computed(() => this.organizations().length);
  protected readonly activeCount = computed(
    () => this.organizations().filter((org) => org.organizationStatus === 'active').length,
  );
  protected readonly inactiveCount = computed(
    () => this.organizations().filter((org) => org.organizationStatus === 'inactive').length,
  );

  protected readonly filterPanelValueOptions = computed<FilterOption[]>(() => {
    const property = this.filterPanelProperty();
    if (property === 'organizationStatus') return this.statusOptions;
    if (property === 'industryTypeName') return this.industryOptions();
    return [];
  });

  protected readonly visibleColumns = computed(() => this.columns.filter((column) => this.columnVisibility()[column.key] ?? true));

  protected readonly gridTemplateColumns = computed(
    () => `56px ${this.visibleColumns().map((column) => column.width).join(' ')} 128px`,
  );

  protected readonly filteredOrganizations = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const filters = this.propertyFilters();
    const dateRange = this.dateRangeFilter();

    const filtered = this.organizations().filter((org) => {
      const matchesSearch =
        !search ||
        org.organizationName.toLowerCase().includes(search) ||
        org.organizationCode.toLowerCase().includes(search) ||
        org.primaryContactPerson.toLowerCase().includes(search);

      const matchesFilters = filters.every((filter) => filter.values.includes(String(org[filter.property])));

      const createdAt = new Date(org.createdAt).getTime();
      const matchesDateRange =
        !dateRange ||
        ((!dateRange.from || createdAt >= new Date(dateRange.from).getTime()) &&
          (!dateRange.to || createdAt <= new Date(`${dateRange.to}T23:59:59.999`).getTime()));

      return matchesSearch && matchesFilters && matchesDateRange;
    });

    const key = this.sortKey();
    const direction = this.sortDirection() === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      const aValue = OrganizationListPage.sortableValue(a, key);
      const bValue = OrganizationListPage.sortableValue(b, key);
      if (aValue < bValue) return -1 * direction;
      if (aValue > bValue) return 1 * direction;
      return 0;
    });
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredOrganizations().length / this.pageSize())));

  protected readonly rangeStart = computed(() => (this.currentPage() - 1) * this.pageSize() + 1);
  protected readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filteredOrganizations().length));

  protected readonly pagedOrganizations = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    const start = (page - 1) * this.pageSize();
    return this.filteredOrganizations().slice(start, start + this.pageSize());
  });

  protected readonly hasFiltersApplied = computed(
    () => !!this.searchTerm() || this.propertyFilters().length > 0 || !!this.dateRangeFilter(),
  );

  private static sortableValue(org: OrganizationListItem, key: string): string | number {
    if (key === 'createdAt') return new Date(org.createdAt).getTime();
    if (key === 'location') return [org.city, org.stateName].filter(Boolean).join(', ').toLowerCase();
    const value = (org as unknown as Record<string, unknown>)[key];
    return typeof value === 'string' ? value.toLowerCase() : '';
  }

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (organizations) => {
          this.organizations.set(organizations);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected onSearchTermChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.propertyFilters.set([]);
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
  }

  protected toggleExpanded(organizationId: string): void {
    this.expandedId.update((current) => (current === organizationId ? null : organizationId));
  }

  protected locationLabel(org: OrganizationListItem): string {
    return [org.city, org.stateName].filter(Boolean).join(', ') || '—';
  }

  protected cellValue(org: OrganizationListItem, key: string): string {
    const value = (org as unknown as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
  }

  protected async goToCreateOrganization(): Promise<void> {
    await this.router.navigate(['/dashboard/organization-setup']);
  }

  protected async goToEditOrganization(): Promise<void> {
    await this.router.navigate(['/dashboard/organization-setup'], { queryParams: { edit: 'true' } });
  }

  protected async goToViewOrganization(): Promise<void> {
    await this.router.navigate(['/dashboard/organizations/view']);
  }

  // Exports exactly what's currently on screen (search + property filters applied, before
  // pagination) - not the raw unfiltered list - so the file matches what the user is looking at.
  protected exportToCsv(): void {
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = [
      'Code',
      'Organization Name',
      'Display Name',
      'Type',
      'Industry',
      'Contact Person',
      'Mobile Number',
      'Location',
      'Status',
      'Created',
    ];

    const rows = this.filteredOrganizations().map((org) =>
      [
        org.organizationCode,
        org.organizationName,
        org.displayName ?? '',
        org.organizationTypeName,
        org.industryTypeName,
        org.primaryContactPerson,
        org.mobileNumber,
        this.locationLabel(org),
        org.organizationStatus === 'active' ? 'Active' : 'Inactive',
        new Date(org.createdAt).toLocaleDateString(),
      ]
        .map((cell) => escapeCell(String(cell)))
        .join(','),
    );

    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `organizations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected toggleSort(column: ColumnDef): void {
    if (!column.sortable) return;
    if (this.sortKey() === column.key) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(column.key);
      this.sortDirection.set('asc');
    }
  }

  protected goToPreviousPage(): void {
    this.currentPage.update((page) => Math.max(1, page - 1));
  }

  protected goToNextPage(): void {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
  }

  // --- Preferences (page size / wrap lines / striped rows / column visibility) ---
  // Edited in a draft copy and only committed on "Confirm", so "Cancel" discards changes - the
  // same pattern as the reference Preferences dialog.
  protected openPreferences(): void {
    this.draftColumnVisibility.set({ ...this.columnVisibility() });
    this.draftWrapLines.set(this.wrapLines());
    this.draftStripedRows.set(this.stripedRows());
    this.draftPageSize.set(this.pageSize());
    this.preferencesOpen.set(true);
  }

  protected closePreferences(): void {
    this.preferencesOpen.set(false);
  }

  protected toggleDraftColumn(key: string, visible: boolean): void {
    this.draftColumnVisibility.update((current) => ({ ...current, [key]: visible }));
  }

  protected applyPreferences(): void {
    this.columnVisibility.set(this.draftColumnVisibility());
    writeStoredColumnVisibility(COLUMN_VISIBILITY_STORAGE_KEY, this.draftColumnVisibility());
    this.wrapLines.set(this.draftWrapLines());
    this.stripedRows.set(this.draftStripedRows());
    this.pageSize.set(this.draftPageSize());
    this.currentPage.set(1);
    this.preferencesOpen.set(false);
  }

  // --- Property filter (AWS-style "property = value(s)" picker) ---
  // `anchor` controls which trigger the panel visually hugs: the "Add filter" button (far right of
  // the toolbar) or the search box itself (far left) - see the --align-end modifier in the shared
  // list stylesheet.
  protected openFilterPanel(anchor: 'search' | 'button' = 'button'): void {
    this.filterPanelAnchor.set(anchor);
    this.filterPanelStep.set('property');
    this.filterPanelProperty.set(null);
    this.filterPanelOpen.set(true);
  }

  // Focusing the search box also reveals the filter picker, so there's a single entry point for
  // both free-text search and property filtering - but only opens it, never resets a panel the
  // user already has mid-selection (e.g. re-focusing after picking a property).
  protected onSearchFocus(): void {
    if (!this.filterPanelOpen()) {
      this.openFilterPanel('search');
    }
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.filterPanelOpen()) return;
    const target = event.target as HTMLElement;
    if (!target.closest('.org-list-toolbar__search')) {
      this.filterPanelOpen.set(false);
    }
  }

  protected closeFilterPanel(): void {
    this.filterPanelOpen.set(false);
  }

  protected pickFilterProperty(property: FilterableProperty): void {
    this.filterPanelProperty.set(property);

    if (property === 'createdAt') {
      const existing = this.dateRangeFilter();
      this.filterPanelDateFrom.set(existing?.from ?? '');
      this.filterPanelDateTo.set(existing?.to ?? '');
      this.filterPanelStep.set('dateRange');
      return;
    }

    const existing = this.propertyFilters().find((filter) => filter.property === property);
    this.filterPanelSelectedValues.set(new Set(existing?.values ?? []));
    this.filterPanelStep.set('values');
  }

  protected onFilterPanelDateFromChange(value: string): void {
    this.filterPanelDateFrom.set(value);
  }

  protected onFilterPanelDateToChange(value: string): void {
    this.filterPanelDateTo.set(value);
  }

  protected applyDateRangeFilter(): void {
    const from = this.filterPanelDateFrom();
    const to = this.filterPanelDateTo();
    this.dateRangeFilter.set(from || to ? { from, to } : null);
    this.currentPage.set(1);
    this.filterPanelOpen.set(false);
  }

  protected removeDateRangeFilter(): void {
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
  }

  protected toggleFilterValue(value: string, checked: boolean): void {
    this.filterPanelSelectedValues.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(value);
      } else {
        next.delete(value);
      }
      return next;
    });
  }

  protected isFilterValueChecked(value: string): boolean {
    return this.filterPanelSelectedValues().has(value);
  }

  protected applyFilterPanel(): void {
    const property = this.filterPanelProperty();
    if (!property) return;

    const values = [...this.filterPanelSelectedValues()];
    const label = FILTERABLE_PROPERTIES.find((candidate) => candidate.key === property)?.label ?? property;

    this.propertyFilters.update((filters) => {
      const withoutThis = filters.filter((filter) => filter.property !== property);
      return values.length > 0 ? [...withoutThis, { property, label, values }] : withoutThis;
    });

    this.currentPage.set(1);
    this.filterPanelOpen.set(false);
  }

  protected removePropertyFilter(property: FilterableProperty): void {
    this.propertyFilters.update((filters) => filters.filter((filter) => filter.property !== property));
    this.currentPage.set(1);
  }

  protected filterValueLabel(property: FilterableProperty, value: string): string {
    if (property === 'organizationStatus') {
      return this.statusOptions.find((option) => option.value === value)?.label ?? value;
    }
    return value;
  }
}
