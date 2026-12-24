import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import type { ItemListFilters, ItemListItem, ItemListSortColumn, ItemStatus } from '../../../../shared/models/item.model';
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

type FilterableProperty = 'organizationId' | 'itemTypeId' | 'itemScope' | 'itemStatus' | 'createdAt';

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

const SCOPE_OPTIONS: FilterOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

const COLUMNS: ColumnDef[] = [
  { key: 'itemCode', label: 'Item Code', sortable: true, width: '120px' },
  { key: 'itemName', label: 'Item Name', sortable: true, width: '1.3fr' },
  { key: 'organizationName', label: 'Organization', sortable: true, width: '1.2fr' },
  { key: 'branchName', label: 'Branch', sortable: false, width: '1.1fr' },
  { key: 'itemTypeName', label: 'Item Type', sortable: true, width: '1fr' },
  { key: 'itemCategoryName', label: 'Category', sortable: true, width: '1fr' },
  { key: 'baseUomName', label: 'UOM', sortable: false, width: '90px' },
  { key: 'itemStatus', label: 'Status', sortable: true, width: '100px' },
  { key: 'createdAt', label: 'Created', sortable: true, width: '110px' },
];

const FILTERABLE_PROPERTIES: { key: FilterableProperty; label: string }[] = [
  { key: 'organizationId', label: 'Organization' },
  { key: 'itemTypeId', label: 'Item Type' },
  { key: 'itemScope', label: 'Associated With' },
  { key: 'itemStatus', label: 'Status' },
  { key: 'createdAt', label: 'Created Date' },
];

// Hidden until the user turns them on from Preferences - these are the columns least needed at a
// glance, so the table starts narrower and less cluttered. Organization is hidden by default here
// because every row a user can see already belongs to an organization they're a member of - the
// column is still there (togglable) for the rarer case of a user with access to more than one.
const DEFAULT_HIDDEN_COLUMNS = ['organizationName', 'branchName', 'baseUomName'];

const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.item';

@Component({
  selector: 'app-item-list-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent, HoverCardPositionDirective],
  templateUrl: './item-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemListPage {
  private readonly itemService = inject(ItemService);
  private readonly organizationService = inject(OrganizationService);
  private readonly platformService = inject(PlatformService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);

  protected readonly canCreate = computed(() => this.permissionService.can('ITEM', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('ITEM', 'EDIT'));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly scopeOptions = SCOPE_OPTIONS;
  protected readonly columns = COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly filterableProperties = FILTERABLE_PROPERTIES;

  protected readonly items = signal<ItemListItem[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly summaryTotal = signal(0);
  protected readonly summaryActive = signal(0);
  protected readonly summaryInactive = signal(0);

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly itemTypes = signal<FilterOption[]>([]);

  protected readonly searchTerm = signal('');
  protected readonly propertyFilters = signal<PropertyFilter[]>([]);
  protected readonly expandedId = signal<string | null>(null);

  protected readonly sortKey = signal<ItemListSortColumn>('createdAt');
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
    if (property === 'itemTypeId') return this.itemTypes();
    if (property === 'itemScope') return this.scopeOptions;
    if (property === 'itemStatus') return this.statusOptions;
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

  private currentFilters(): ItemListFilters {
    const filters: ItemListFilters = {};
    const search = this.searchTerm().trim();
    if (search) filters.search = search;

    for (const filter of this.propertyFilters()) {
      if (filter.property === 'itemScope') {
        filters.itemScope = filter.value as 'organization' | 'branch';
      } else if (filter.property === 'itemStatus') {
        filters.itemStatus = filter.value as ItemStatus;
      } else if (filter.property === 'organizationId') {
        filters.organizationId = filter.value;
      } else if (filter.property === 'itemTypeId') {
        filters.itemTypeId = filter.value;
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
      .getMasters('ITEM_TYPE')
      .pipe(takeUntilDestroyed())
      .subscribe((masters) => this.itemTypes.set(masters.map((master) => ({ value: master.id, label: master.masterName }))));

    this.itemService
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
          return this.itemService.listItems({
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

  protected toggleExpanded(itemId: string): void {
    this.expandedId.update((current) => (current === itemId ? null : itemId));
  }

  protected cellValue(item: ItemListItem, key: string): string {
    if (key === 'branchName') return item.branchName ?? 'Whole Organization';
    if (key === 'itemCategoryName') return item.itemCategoryName ?? '—';
    const value = (item as unknown as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
  }

  protected async goToCreateItem(): Promise<void> {
    await this.router.navigate(['/dashboard/items/create']);
  }

  protected async goToEditItem(itemId: string): Promise<void> {
    await this.router.navigate(['/dashboard/items', itemId, 'edit']);
  }

  protected async goToViewItem(itemId: string): Promise<void> {
    await this.router.navigate(['/dashboard/items', itemId, 'view']);
  }

  // Exports every row matching the current search/filters (not just the current page) by making
  // a one-off fetch sized to the full matching count, rather than exporting only what happens to
  // be on screen.
  protected async exportToCsv(): Promise<void> {
    const total = this.totalCount();
    if (total === 0) return;

    const result = await firstValueFrom(
      this.itemService.listItems({
        filters: this.currentFilters(),
        sortColumn: this.sortKey(),
        sortDirection: this.sortDirection(),
        page: 1,
        pageSize: total,
      }),
    );

    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = ['Item Code', 'Item Name', 'Organization', 'Organization Code', 'Branch', 'Item Type', 'Category', 'UOM', 'Status', 'Created'];

    const rows = result.items.map((item) =>
      [
        item.itemCode,
        item.itemName,
        item.organizationName,
        item.organizationCode,
        item.branchName ?? 'Whole Organization',
        item.itemTypeName,
        item.itemCategoryName ?? '',
        item.baseUomName,
        item.itemStatus === 'active' ? 'Active' : 'Inactive',
        new Date(item.createdAt).toLocaleDateString(),
      ]
        .map((cell) => escapeCell(String(cell)))
        .join(','),
    );

    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `items-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected toggleSort(column: ColumnDef): void {
    if (!column.sortable) return;
    if (this.sortKey() === column.key) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(column.key as ItemListSortColumn);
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
