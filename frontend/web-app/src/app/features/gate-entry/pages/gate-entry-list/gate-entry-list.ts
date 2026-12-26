import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { GateEntryService } from '../../../../core/services/gate-entry.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import type { GateEntryListFilters, GateEntryListItem, GateEntryListSortColumn, GateEntryStatus, GateEntryType } from '../../../../shared/models/gate-entry.model';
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

type FilterableProperty = 'gateEntryStatus' | 'entryDate';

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

const ENTRY_TYPE_OPTIONS: { value: GateEntryType; label: string; hint: string }[] = [
  { value: 'DISPATCH', label: 'Dispatch', hint: 'Outgoing vehicles carrying goods out to a customer or another location.' },
  { value: 'RAW_MATERIAL', label: 'Raw Material', hint: 'Incoming vehicles bringing raw material in from a supplier.' },
];

const STATUS_OPTIONS: FilterOption[] = [
  { value: 'WAITING', label: 'Waiting' },
  { value: 'INSIDE_FACTORY', label: 'Inside Factory' },
  { value: 'LOADING', label: 'Loading' },
  { value: 'COMPLETED', label: 'Loading Completed' },
  { value: 'EXITED', label: 'Exited' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

// Order here drives both the header row and every data row - hiding a column (via Preferences)
// just filters this list down, it does not change column identity or sort keys. Organization,
// branch and entry type are deliberately not columns here: the entire page is already scoped to
// one organization/branch (via the logged-in user's context) and one entry type (via the toggle
// above the stat cards), so repeating that on every row would be redundant.
const COLUMNS: ColumnDef[] = [
  { key: 'gateEntryNo', label: 'Gate Entry No', sortable: true, width: '1.2fr' },
  { key: 'entryDateTime', label: 'Entry Date/Time', sortable: true, width: '160px' },
  { key: 'vehicleNo', label: 'Vehicle No', sortable: true, width: '140px' },
  { key: 'party', label: 'Customer / Supplier', sortable: false, width: '1.4fr' },
  { key: 'gateEntryStatus', label: 'Status', sortable: true, width: '140px' },
  { key: 'createdAt', label: 'Created', sortable: true, width: '120px' },
];

const DEFAULT_HIDDEN_COLUMNS: string[] = [];
const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.gate-entry';

const FILTERABLE_PROPERTIES: { key: FilterableProperty; label: string }[] = [
  { key: 'gateEntryStatus', label: 'Status' },
  { key: 'entryDate', label: 'Entry Date' },
];

@Component({
  selector: 'app-gate-entry-list-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent, ModalComponent, HoverCardPositionDirective],
  templateUrl: './gate-entry-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GateEntryListPage {
  private readonly gateEntryService = inject(GateEntryService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canCreate = computed(() => this.permissionService.can('VEHICLE_GATE_ENTRY', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('VEHICLE_GATE_ENTRY', 'EDIT'));

  protected readonly entryTypeOptions = ENTRY_TYPE_OPTIONS;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly columns = COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly filterableProperties = FILTERABLE_PROPERTIES;

  // The whole page - stat cards and table alike - is scoped to one entry type at a time.
  protected readonly selectedEntryType = signal<GateEntryType>('DISPATCH');

  protected readonly items = signal<GateEntryListItem[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly summaryTotal = signal(0);
  protected readonly summaryInsideFactory = signal(0);
  protected readonly summaryLoading = signal(0);
  protected readonly summaryCompleted = signal(0);

  protected readonly searchTerm = signal('');
  protected readonly propertyFilters = signal<PropertyFilter[]>([]);
  protected readonly expandedId = signal<string | null>(null);

  protected readonly sortKey = signal<GateEntryListSortColumn>('entryDateTime');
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

  protected readonly createChooserOpen = signal(false);

  protected readonly filterPanelOpen = signal(false);
  protected readonly filterPanelAnchor = signal<'search' | 'button'>('button');
  protected readonly filterPanelStep = signal<'property' | 'values' | 'dateRange'>('property');
  protected readonly filterPanelProperty = signal<FilterableProperty | null>(null);
  protected readonly filterPanelDateFrom = signal('');
  protected readonly filterPanelDateTo = signal('');
  protected readonly dateRangeFilter = signal<DateRangeFilter | null>(null);

  protected readonly filterPanelValueOptions = computed<FilterOption[]>(() => {
    const property = this.filterPanelProperty();
    if (property === 'gateEntryStatus') return this.statusOptions;
    return [];
  });

  protected readonly visibleColumns = computed(() => this.columns.filter((column) => this.columnVisibility()[column.key] ?? true));

  // The "party" column reads as Customer for a dispatch and Supplier for a raw material entry -
  // every row on screen shares the one entry type this page is currently scoped to, so the column
  // can just say which one plainly instead of the generic "Customer / Supplier" combined label.
  protected readonly partyColumnLabel = computed(() => (this.selectedEntryType() === 'DISPATCH' ? 'Customer' : 'Supplier'));

  protected readonly activeEntryTypeLabel = computed(
    () => this.entryTypeOptions.find((option) => option.value === this.selectedEntryType())?.label ?? '',
  );

  protected readonly gridTemplateColumns = computed(() => `56px ${this.visibleColumns().map((column) => column.width).join(' ')} 128px`);

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly rangeStart = computed(() => (this.totalCount() === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1));
  protected readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.totalCount()));

  protected readonly hasFiltersApplied = computed(() => !!this.searchTerm() || this.propertyFilters().length > 0 || !!this.dateRangeFilter());

  private readonly refetch$ = new Subject<void>();

  private currentFilters(): GateEntryListFilters {
    const filters: GateEntryListFilters = { entryType: this.selectedEntryType() };
    const search = this.searchTerm().trim();
    if (search) filters.search = search;

    for (const filter of this.propertyFilters()) {
      if (filter.property === 'gateEntryStatus') {
        filters.gateEntryStatus = filter.value as GateEntryStatus;
      }
    }

    const dateRange = this.dateRangeFilter();
    if (dateRange?.from) filters.entryDateFrom = dateRange.from;
    if (dateRange?.to) filters.entryDateTo = dateRange.to;

    return filters;
  }

  constructor() {
    this.loadSummary();

    this.refetch$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          this.loading.set(true);
          this.loadError.set(null);
          return this.gateEntryService.listGateEntries({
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

  private loadSummary(): void {
    this.gateEntryService
      .getSummaryCounts(this.selectedEntryType())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => {
        this.summaryTotal.set(summary.total);
        this.summaryInsideFactory.set(summary.insideFactory);
        this.summaryLoading.set(summary.loading);
        this.summaryCompleted.set(summary.completed);
      });
  }

  private refresh(): void {
    this.refetch$.next();
  }

  protected onEntryTypeChange(entryType: GateEntryType): void {
    if (this.selectedEntryType() === entryType) return;
    this.selectedEntryType.set(entryType);
    this.currentPage.set(1);
    this.loadSummary();
    this.refresh();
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

  protected toggleExpanded(gateEntryId: string): void {
    this.expandedId.update((current) => (current === gateEntryId ? null : gateEntryId));
  }

  protected statusLabel(status: GateEntryStatus): string {
    return this.statusOptions.find((option) => option.value === status)?.label ?? status;
  }

  // The gate lifecycle status (Waiting/Inside Factory/...) stays the authority behind permissions
  // and filtering, but on its own it says nothing about whether the vehicle has actually been
  // weighed - this derives a plainer, weighment-progress status instead: Raw Material records
  // Gross Weight on the first stop and Tare Weight on the second; Dispatch is the other way
  // around (empty vehicle weighed before loading, full vehicle weighed after).
  protected activityStatus(item: GateEntryListItem): string {
    if (item.gateEntryStatus === 'EXITED') return 'Exited';
    if (!item.hasFirstWeighment) return 'Entry Done';
    const firstWeightLabel = item.entryType === 'DISPATCH' ? 'Tare Weight Done' : 'Gross Weight Done';
    if (!item.hasSecondWeighment) return firstWeightLabel;
    return item.entryType === 'DISPATCH' ? 'Gross Weight Done' : 'Tare Weight Done';
  }

  protected partyName(item: GateEntryListItem): string {
    return item.customerName ?? item.supplierName ?? '—';
  }

  protected openCreateChooser(): void {
    this.createChooserOpen.set(true);
  }

  protected closeCreateChooser(): void {
    this.createChooserOpen.set(false);
  }

  protected async goToCreateGateEntry(entryType: GateEntryType): Promise<void> {
    this.createChooserOpen.set(false);
    await this.router.navigate(['/dashboard/gate-entries/create'], { queryParams: { entryType } });
  }

  protected async goToEditGateEntry(gateEntryId: string): Promise<void> {
    await this.router.navigate(['/dashboard/gate-entries', gateEntryId, 'edit']);
  }

  protected async goToViewGateEntry(gateEntryId: string): Promise<void> {
    await this.router.navigate(['/dashboard/gate-entries', gateEntryId, 'view']);
  }

  protected toggleSort(column: ColumnDef): void {
    if (!column.sortable) return;
    if (this.sortKey() === column.key) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(column.key as GateEntryListSortColumn);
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

  // --- Preferences (page size / wrap lines / striped rows / column visibility) ---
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
    this.refresh();
  }

  // Exports exactly what's currently on screen (current entry type, search + property filters
  // applied) rather than a fresh unfiltered fetch, so the file matches what the user is looking at.
  protected exportToCsv(): void {
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = ['Gate Entry No', 'Entry Date/Time', 'Vehicle No', 'Customer / Supplier', 'Status', 'Created'];

    const rows = this.items().map((item) =>
      [
        item.gateEntryNo,
        new Date(item.entryDateTime).toLocaleString(),
        item.vehicleNo,
        this.partyName(item),
        this.activityStatus(item),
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
    link.download = `gate-entries-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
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

    if (property === 'entryDate') {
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
