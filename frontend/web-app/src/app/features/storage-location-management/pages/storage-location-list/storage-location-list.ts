import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { StorageLocationService } from '../../../../core/services/storage-location.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import type {
  StorageLocationListFilters,
  StorageLocationListItem,
  StorageLocationListSortColumn,
  StorageLocationStatus,
  StorageStructure,
} from '../../../../shared/models/storage-location.model';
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

type FilterableProperty = 'organizationId' | 'storageLocationTypeId' | 'storageStructure' | 'storageLocationStatus' | 'createdAt';

interface PropertyFilter {
  property: FilterableProperty;
  label: string;
  value: string;
  valueLabel: string;
}

interface DateRangeFilter {
  from: string;
  to: string;
}

const STATUS_OPTIONS: FilterOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const STRUCTURE_OPTIONS: FilterOption[] = [
  { value: 'branch', label: 'Branch (direct)' },
  { value: 'warehouse', label: 'Warehouse' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

const COLUMNS: ColumnDef[] = [
  { key: 'storageLocationCode', label: 'Location Code', sortable: true, width: '140px' },
  { key: 'storageLocationName', label: 'Location Name', sortable: true, width: '1.3fr' },
  { key: 'organizationName', label: 'Organization', sortable: true, width: '1.1fr' },
  { key: 'branchName', label: 'Branch', sortable: true, width: '1fr' },
  { key: 'warehouseName', label: 'Warehouse', sortable: true, width: '1fr' },
  { key: 'storageLocationTypeName', label: 'Location Type', sortable: true, width: '1fr' },
  { key: 'storageLocationStatus', label: 'Status', sortable: true, width: '100px' },
  { key: 'createdAt', label: 'Created', sortable: true, width: '110px' },
];

const FILTERABLE_PROPERTIES: { key: FilterableProperty; label: string }[] = [
  { key: 'organizationId', label: 'Organization' },
  { key: 'storageLocationTypeId', label: 'Storage Location Type' },
  { key: 'storageStructure', label: 'Belongs To' },
  { key: 'storageLocationStatus', label: 'Status' },
  { key: 'createdAt', label: 'Created Date' },
];

// No columns are hidden by default here - unlike branch/supplier, this page has no city/district/
// contact person/mobile number columns to begin with.
const DEFAULT_HIDDEN_COLUMNS: string[] = [];

const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.storage-location';

@Component({
  selector: 'app-storage-location-list-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent, HoverCardPositionDirective],
  templateUrl: './storage-location-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorageLocationListPage {
  private readonly storageLocationService = inject(StorageLocationService);
  private readonly organizationService = inject(OrganizationService);
  private readonly platformService = inject(PlatformService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);

  protected readonly canCreate = computed(() => this.permissionService.can('STORAGE_LOCATION', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('STORAGE_LOCATION', 'EDIT'));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly structureOptions = STRUCTURE_OPTIONS;
  protected readonly columns = COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly filterableProperties = FILTERABLE_PROPERTIES;

  protected readonly items = signal<StorageLocationListItem[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly summaryTotal = signal(0);
  protected readonly summaryActive = signal(0);
  protected readonly summaryInactive = signal(0);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly storageLocationTypes = signal<FilterOption[]>([]);

  protected readonly searchTerm = signal('');
  protected readonly propertyFilters = signal<PropertyFilter[]>([]);
  protected readonly expandedId = signal<string | null>(null);

  protected readonly sortKey = signal<StorageLocationListSortColumn>('createdAt');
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
  protected readonly filterPanelDateFrom = signal('');
  protected readonly filterPanelDateTo = signal('');
  protected readonly dateRangeFilter = signal<DateRangeFilter | null>(null);

  protected readonly filterPanelValueOptions = computed<FilterOption[]>(() => {
    const property = this.filterPanelProperty();
    if (property === 'organizationId') {
      return this.organizations().map((org) => ({ value: org.id, label: `${org.organizationName} (${org.organizationCode})` }));
    }
    if (property === 'storageLocationTypeId') return this.storageLocationTypes();
    if (property === 'storageStructure') return this.structureOptions;
    if (property === 'storageLocationStatus') return this.statusOptions;
    return [];
  });

  protected readonly visibleColumns = computed(() => this.columns.filter((column) => this.columnVisibility()[column.key] ?? true));
  protected readonly gridTemplateColumns = computed(() => `56px ${this.visibleColumns().map((column) => column.width).join(' ')} 128px`);

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly rangeStart = computed(() => (this.totalCount() === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1));
  protected readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.totalCount()));

  protected readonly hasFiltersApplied = computed(
    () => !!this.searchTerm() || this.propertyFilters().length > 0 || !!this.dateRangeFilter(),
  );

  private readonly refetch$ = new Subject<void>();

  private currentFilters(): StorageLocationListFilters {
    const filters: StorageLocationListFilters = {};
    const search = this.searchTerm().trim();
    if (search) filters.search = search;

    for (const filter of this.propertyFilters()) {
      if (filter.property === 'storageStructure') {
        filters.storageStructure = filter.value as StorageStructure;
      } else if (filter.property === 'storageLocationStatus') {
        filters.storageLocationStatus = filter.value as StorageLocationStatus;
      } else if (filter.property === 'organizationId') {
        filters.organizationId = filter.value;
      } else if (filter.property === 'storageLocationTypeId') {
        filters.storageLocationTypeId = filter.value;
      }
    }

    const dateRange = this.dateRangeFilter();
    if (dateRange?.from) filters.createdAtFrom = dateRange.from;
    if (dateRange?.to) filters.createdAtTo = dateRange.to;

    return filters;
  }

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => this.organizations.set(organizations));

    this.platformService
      .getMasters('STORAGE_LOCATION_TYPE')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.storageLocationTypes.set(masters.map((master) => ({ value: master.id, label: master.masterName }))));

    this.storageLocationService
      .getSummaryCounts()
      .pipe(takeUntilDestroyed())
      .subscribe((summary) => {
        this.summaryTotal.set(summary.total);
        this.summaryActive.set(summary.active);
        this.summaryInactive.set(summary.inactive);
      });

    this.refetch$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          this.loading.set(true);
          this.loadError.set(null);
          return this.storageLocationService.listStorageLocations({
            filters: this.currentFilters(),
            sortColumn: this.sortKey(),
            sortDirection: this.sortDirection(),
            page: this.currentPage(),
            pageSize: this.pageSize(),
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.totalCount.set(result.totalCount);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });

    this.refetch$.next();
  }

  private refresh(): void {
    this.refetch$.next();
  }

  protected onSearchTermChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.refresh();
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.propertyFilters.set([]);
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
    this.refresh();
  }

  protected toggleExpanded(storageLocationId: string): void {
    this.expandedId.update((current) => (current === storageLocationId ? null : storageLocationId));
  }

  protected cellValue(storageLocation: StorageLocationListItem, key: string): string {
    const value = (storageLocation as unknown as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
  }

  protected async goToCreateStorageLocation(): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations/create']);
  }

  protected async goToEditStorageLocation(storageLocationId: string): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations', storageLocationId, 'edit']);
  }

  protected async goToViewStorageLocation(storageLocationId: string): Promise<void> {
    await this.router.navigate(['/dashboard/storage-locations', storageLocationId, 'view']);
  }

  // Exports every row matching the current search/filters (not just the current page) by making
  // a one-off fetch sized to the full matching count, rather than exporting only what happens to
  // be on screen.
  protected async exportToCsv(): Promise<void> {
    const total = this.totalCount();
    if (total === 0) return;

    const result = await firstValueFrom(
      this.storageLocationService.listStorageLocations({
        filters: this.currentFilters(),
        sortColumn: this.sortKey(),
        sortDirection: this.sortDirection(),
        page: 1,
        pageSize: total,
      }),
    );

    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = ['Location Code', 'Location Name', 'Organization', 'Branch', 'Warehouse', 'Location Type', 'Status', 'Created'];

    const rows = result.items.map((storageLocation) =>
      [
        storageLocation.storageLocationCode,
        storageLocation.storageLocationName,
        storageLocation.organizationName,
        storageLocation.branchName,
        storageLocation.warehouseName ?? 'Not Applicable',
        storageLocation.storageLocationTypeName,
        storageLocation.storageLocationStatus === 'active' ? 'Active' : 'Inactive',
        new Date(storageLocation.createdAt).toLocaleDateString(),
      ]
        .map((cell) => escapeCell(String(cell)))
        .join(','),
    );

    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `storage-locations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected toggleSort(column: ColumnDef): void {
    if (!column.sortable) return;
    if (this.sortKey() === column.key) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(column.key as StorageLocationListSortColumn);
      this.sortDirection.set('asc');
    }
    this.refresh();
  }

  protected goToPreviousPage(): void {
    this.currentPage.update((page) => Math.max(1, page - 1));
    this.refresh();
  }

  protected goToNextPage(): void {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
    this.refresh();
  }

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
    const pageSizeChanged = this.pageSize() !== this.draftPageSize();
    this.pageSize.set(this.draftPageSize());
    this.preferencesOpen.set(false);
    if (pageSizeChanged) {
      this.currentPage.set(1);
      this.refresh();
    }
  }

  protected openFilterPanel(anchor: 'search' | 'button' = 'button'): void {
    this.filterPanelAnchor.set(anchor);
    this.filterPanelStep.set('property');
    this.filterPanelProperty.set(null);
    this.filterPanelOpen.set(true);
  }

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
    this.refresh();
  }

  protected removeDateRangeFilter(): void {
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
    this.refresh();
  }

  protected filterPropertyLabel(property: FilterableProperty): string {
    return FILTERABLE_PROPERTIES.find((candidate) => candidate.key === property)?.label ?? property;
  }

  protected pickFilterValue(option: FilterOption): void {
    const property = this.filterPanelProperty();
    if (!property) return;

    this.propertyFilters.update((filters) => [
      ...filters.filter((filter) => filter.property !== property),
      { property, label: this.filterPropertyLabel(property), value: option.value, valueLabel: option.label },
    ]);

    this.currentPage.set(1);
    this.filterPanelOpen.set(false);
    this.refresh();
  }

  protected removePropertyFilter(property: FilterableProperty): void {
    this.propertyFilters.update((filters) => filters.filter((filter) => filter.property !== property));
    this.currentPage.set(1);
    this.refresh();
  }
}
