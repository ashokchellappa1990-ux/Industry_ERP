import { DatePipe, DecimalPipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { GrnService } from '../../../../core/services/grn.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import { GRN_PURCHASE_INVOICE_STATUS_LABELS, GRN_STATUS_LABELS } from '../../../../shared/models/grn.model';
import type {
  GrnEligibleGateEntry,
  GrnEligibleGateEntrySortColumn,
  GrnListFilters,
  GrnListItem,
  GrnListSortColumn,
  GrnPaymentStatus,
  GrnPurchaseInvoiceStatus,
  GrnSourceType,
  GrnStatus,
} from '../../../../shared/models/grn.model';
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

interface PendingColumnDef {
  key: GrnEligibleGateEntrySortColumn;
  label: string;
  sortable: boolean;
  width: string;
}

type FilterableProperty = 'sourceType' | 'grnStatus' | 'paymentStatus' | 'purchaseInvoiceStatus' | 'grnDate' | 'supplierName';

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

// Same column-width convention every other list page uses (see branch-list.ts/customer-list.ts/
// employee-list.ts etc.): a short structured code gets a fixed px width and truncates with an
// ellipsis if needed (GRN No, Invoice No - full value is still on the hover card); a free-text name
// field gets a bare fr share of whatever space is left (Supplier); and fixed-format values (date,
// quantity, status, total) get a fixed px width sized to their content. On a narrow viewport the
// table scrolls horizontally (shared .org-list-table-scroll fade-shadow cue) exactly like every
// other multi-column list page already does - that's expected, not a bug to engineer around.
const COLUMNS: ColumnDef[] = [
  { key: 'grnNo', label: 'GRN No', sortable: true, width: '150px' },
  { key: 'grnDate', label: 'GRN Date', sortable: true, width: '110px' },
  { key: 'supplierName', label: 'Supplier', sortable: true, width: '1.3fr' },
  { key: 'totalQuantity', label: 'QTY (Kgs)', sortable: false, width: '90px' },
  { key: 'invoiceNo', label: 'Invoice No', sortable: false, width: '140px' },
  // GRN Status sits on its own line; Payment + Purchase Invoice Status share the line below it.
  { key: 'status', label: 'Status', sortable: false, width: '160px' },
  { key: 'grandTotal', label: 'Grand Total', sortable: true, width: '120px' },
];

const PENDING_COLUMNS: PendingColumnDef[] = [
  { key: 'gateEntryNo', label: 'Gate Entry No', sortable: true, width: '1.1fr' },
  { key: 'entryDateTime', label: 'Entry Date', sortable: true, width: '130px' },
  { key: 'vehicleNo', label: 'Vehicle No', sortable: true, width: '1.1fr' },
  { key: 'supplierName', label: 'Supplier', sortable: true, width: '1.3fr' },
  { key: 'grossWeight', label: 'Gross Wt (Kgs)', sortable: true, width: '110px' },
  { key: 'tareWeight', label: 'Tare Wt (Kgs)', sortable: true, width: '110px' },
  { key: 'netWeight', label: 'Net Wt (Kgs)', sortable: true, width: '110px' },
];

const SOURCE_TYPE_LABELS: Record<GrnSourceType, string> = {
  MANUAL: 'Without PO',
  GATE_ENTRY: 'From Gate Entry',
};

const SOURCE_TYPE_OPTIONS: FilterOption[] = [
  { value: 'MANUAL', label: 'Without PO' },
  { value: 'GATE_ENTRY', label: 'From Gate Entry' },
];

const GRN_STATUS_OPTIONS: FilterOption[] = [
  { value: 'DRAFT', label: 'Submitted' },
  { value: 'POSTED', label: 'Posted' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const PAYMENT_STATUS_OPTIONS: FilterOption[] = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partially Paid' },
  { value: 'PAID', label: 'Fully Paid' },
];

const PAYMENT_STATUS_LABELS: Record<GrnPaymentStatus, string> = {
  UNPAID: 'Unpaid',
  PARTIAL: 'Partially Paid',
  PAID: 'Fully Paid',
};

const PURCHASE_INVOICE_STATUS_OPTIONS: FilterOption[] = [
  { value: 'NOT_POSTED', label: GRN_PURCHASE_INVOICE_STATUS_LABELS.NOT_POSTED },
  { value: 'POSTED', label: GRN_PURCHASE_INVOICE_STATUS_LABELS.POSTED },
  { value: 'CANCELLED', label: GRN_PURCHASE_INVOICE_STATUS_LABELS.CANCELLED },
];

const FILTERABLE_PROPERTIES: { key: FilterableProperty; label: string }[] = [
  { key: 'supplierName', label: 'Supplier' },
  { key: 'sourceType', label: 'Source' },
  { key: 'grnStatus', label: 'Status' },
  { key: 'paymentStatus', label: 'Payment' },
  { key: 'purchaseInvoiceStatus', label: 'Purchase Invoice Status' },
  { key: 'grnDate', label: 'GRN Date' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

const DEFAULT_HIDDEN_COLUMNS: string[] = [];
const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.grn';

type GrnListTab = 'pending' | 'complete';

@Component({
  selector: 'app-grn-list-page',
  imports: [DatePipe, DecimalPipe, AlertComponent, ButtonComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent, HoverCardPositionDirective],
  templateUrl: './grn-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrnListPage {
  private readonly grnService = inject(GrnService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canCreate = computed(() => this.permissionService.can('GOODS_RECEIPT_NOTE', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('GOODS_RECEIPT_NOTE', 'EDIT'));

  protected readonly columns = COLUMNS;
  protected readonly pendingColumns = PENDING_COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly sourceTypeLabels = SOURCE_TYPE_LABELS;
  protected readonly filterableProperties = FILTERABLE_PROPERTIES;
  protected readonly sourceTypeOptions = SOURCE_TYPE_OPTIONS;
  protected readonly grnStatusOptions = GRN_STATUS_OPTIONS;
  protected readonly paymentStatusOptions = PAYMENT_STATUS_OPTIONS;
  protected readonly purchaseInvoiceStatusOptions = PURCHASE_INVOICE_STATUS_OPTIONS;

  protected readonly activeTab = signal<GrnListTab>('pending');
  protected readonly expandedId = signal<string | null>(null);

  // ---- Complete tab (created GRN records) ----
  protected readonly items = signal<GrnListItem[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly summaryTotal = signal(0);
  protected readonly summaryDraft = signal(0);
  protected readonly summaryPosted = signal(0);
  protected readonly summaryUnpaid = signal(0);

  protected readonly searchTerm = signal('');
  protected readonly propertyFilters = signal<PropertyFilter[]>([]);
  protected readonly dateRangeFilter = signal<DateRangeFilter | null>(null);

  protected readonly sortKey = signal<GrnListSortColumn>('grnDate');
  protected readonly sortDirection = signal<'asc' | 'desc'>('desc');

  protected readonly columnVisibility = signal<Record<string, boolean>>(
    readStoredColumnVisibility(COLUMN_VISIBILITY_STORAGE_KEY, Object.fromEntries(COLUMNS.map((column) => [column.key, !DEFAULT_HIDDEN_COLUMNS.includes(column.key)]))),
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
  protected readonly filterPanelStep = signal<'property' | 'values' | 'dateRange' | 'text'>('property');
  protected readonly filterPanelProperty = signal<FilterableProperty | null>(null);
  protected readonly filterPanelDateFrom = signal('');
  protected readonly filterPanelDateTo = signal('');
  protected readonly filterPanelTextValue = signal('');

  protected readonly filterPanelValueOptions = computed<FilterOption[]>(() => {
    const property = this.filterPanelProperty();
    if (property === 'sourceType') return this.sourceTypeOptions;
    if (property === 'grnStatus') return this.grnStatusOptions;
    if (property === 'paymentStatus') return this.paymentStatusOptions;
    if (property === 'purchaseInvoiceStatus') return this.purchaseInvoiceStatusOptions;
    return [];
  });

  protected readonly visibleColumns = computed(() => this.columns.filter((column) => this.columnVisibility()[column.key] ?? true));
  protected readonly gridTemplateColumns = computed(() => `56px ${this.visibleColumns().map((column) => column.width).join(' ')} 128px`);
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly rangeStart = computed(() => (this.totalCount() === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1));
  protected readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.totalCount()));
  protected readonly hasFiltersApplied = computed(() => !!this.searchTerm() || this.propertyFilters().length > 0 || !!this.dateRangeFilter());

  private readonly refetch$ = new Subject<void>();

  // ---- Pending tab (eligible gate entries awaiting GRN conversion) ----
  protected readonly pendingItems = signal<GrnEligibleGateEntry[]>([]);
  protected readonly pendingTotalCount = signal(0);
  protected readonly pendingLoading = signal(true);
  protected readonly pendingLoadError = signal<string | null>(null);
  protected readonly pendingSearchTerm = signal('');
  protected readonly pendingDateRangeFilter = signal<DateRangeFilter | null>(null);
  protected readonly pendingSortKey = signal<GrnEligibleGateEntrySortColumn>('entryDateTime');
  protected readonly pendingSortDirection = signal<'asc' | 'desc'>('desc');
  protected readonly pendingPageSize = signal<number>(PAGE_SIZE_OPTIONS[1]);
  protected readonly pendingCurrentPage = signal(1);
  protected readonly pendingWrapLines = signal(false);
  protected readonly pendingStripedRows = signal(false);

  protected readonly pendingPreferencesOpen = signal(false);
  protected readonly pendingDraftWrapLines = signal(false);
  protected readonly pendingDraftStripedRows = signal(false);
  protected readonly pendingDraftPageSize = signal<number>(PAGE_SIZE_OPTIONS[1]);

  protected readonly pendingSupplierNameFilter = signal<string | null>(null);

  protected readonly pendingFilterPanelOpen = signal(false);
  protected readonly pendingFilterPanelAnchor = signal<'search' | 'button'>('button');
  protected readonly pendingFilterPanelDateFrom = signal('');
  protected readonly pendingFilterPanelDateTo = signal('');
  protected readonly pendingFilterPanelSupplierName = signal('');

  protected readonly pendingGridTemplateColumns = computed(() => `56px ${this.pendingColumns.map((column) => column.width).join(' ')} 110px`);
  protected readonly pendingTotalPages = computed(() => Math.max(1, Math.ceil(this.pendingTotalCount() / this.pendingPageSize())));
  protected readonly pendingRangeStart = computed(() => (this.pendingTotalCount() === 0 ? 0 : (this.pendingCurrentPage() - 1) * this.pendingPageSize() + 1));
  protected readonly pendingRangeEnd = computed(() => Math.min(this.pendingCurrentPage() * this.pendingPageSize(), this.pendingTotalCount()));
  protected readonly pendingHasFiltersApplied = computed(
    () => !!this.pendingSearchTerm() || !!this.pendingDateRangeFilter() || !!this.pendingSupplierNameFilter(),
  );

  private readonly pendingRefetch$ = new Subject<void>();

  private currentFilters(): GrnListFilters {
    const filters: GrnListFilters = {};
    const search = this.searchTerm().trim();
    if (search) filters.search = search;

    for (const filter of this.propertyFilters()) {
      if (filter.property === 'sourceType') filters.sourceType = filter.value as GrnSourceType;
      else if (filter.property === 'grnStatus') filters.grnStatus = filter.value as GrnStatus;
      else if (filter.property === 'paymentStatus') filters.paymentStatus = filter.value as GrnPaymentStatus;
      else if (filter.property === 'purchaseInvoiceStatus') filters.purchaseInvoiceStatus = filter.value as GrnPurchaseInvoiceStatus;
      else if (filter.property === 'supplierName') filters.supplierName = filter.value;
    }

    const dateRange = this.dateRangeFilter();
    if (dateRange?.from) filters.grnDateFrom = dateRange.from;
    if (dateRange?.to) filters.grnDateTo = dateRange.to;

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
          return this.grnService.listGrns({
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

    this.pendingRefetch$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          this.pendingLoading.set(true);
          this.pendingLoadError.set(null);
          return this.grnService.listEligibleGateEntries({
            search: this.pendingSearchTerm().trim() || undefined,
            supplierName: this.pendingSupplierNameFilter() ?? undefined,
            sortColumn: this.pendingSortKey(),
            sortDirection: this.pendingSortDirection(),
            page: this.pendingCurrentPage(),
            pageSize: this.pendingPageSize(),
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (result) => {
          this.pendingItems.set(result.items);
          this.pendingTotalCount.set(result.totalCount);
          this.pendingLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.pendingLoadError.set(extractApiError(error).message);
          this.pendingLoading.set(false);
        },
      });

    this.refetch$.next();
    this.pendingRefetch$.next();
  }

  private loadSummary(): void {
    this.grnService
      .getSummaryCounts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => {
        this.summaryTotal.set(summary.total);
        this.summaryDraft.set(summary.draft);
        this.summaryPosted.set(summary.posted);
        this.summaryUnpaid.set(summary.unpaid);
      });
  }

  protected switchTab(tab: GrnListTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.expandedId.set(null);
  }

  protected toggleExpanded(id: string): void {
    this.expandedId.update((current) => (current === id ? null : id));
  }

  private refresh(): void {
    this.refetch$.next();
  }

  protected onSearchTermChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.refresh();
  }

  protected onSearchFocus(): void {
    if (!this.filterPanelOpen()) this.openFilterPanel('search');
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.propertyFilters.set([]);
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
    this.refresh();
  }

  protected sourceTypeLabel(sourceType: GrnSourceType): string {
    return this.sourceTypeLabels[sourceType] ?? sourceType;
  }

  protected statusLabel(status: GrnStatus): string {
    return GRN_STATUS_LABELS[status] ?? status;
  }

  protected purchaseInvoiceStatusLabel(status: GrnPurchaseInvoiceStatus): string {
    return GRN_PURCHASE_INVOICE_STATUS_LABELS[status] ?? status;
  }

  protected paymentStatusLabel(status: GrnPaymentStatus): string {
    return PAYMENT_STATUS_LABELS[status] ?? status;
  }

  protected async goToCreateManualGrn(): Promise<void> {
    await this.router.navigate(['/dashboard/grns/create'], { queryParams: { sourceType: 'MANUAL' } });
  }

  protected async goToContinueFromGateEntry(gateEntryId: string): Promise<void> {
    await this.router.navigate(['/dashboard/grns/create'], { queryParams: { sourceType: 'GATE_ENTRY', gateEntryId } });
  }

  protected async goToEditGrn(grnId: string): Promise<void> {
    await this.router.navigate(['/dashboard/grns', grnId, 'edit']);
  }

  protected async goToViewGrn(grnId: string): Promise<void> {
    await this.router.navigate(['/dashboard/grns', grnId, 'view']);
  }

  protected toggleSort(column: ColumnDef): void {
    if (!column.sortable) return;
    if (this.sortKey() === column.key) {
      this.sortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortKey.set(column.key as GrnListSortColumn);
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

  protected closeFilterPanel(): void {
    this.filterPanelOpen.set(false);
  }

  protected filterPropertyLabel(property: FilterableProperty): string {
    return FILTERABLE_PROPERTIES.find((candidate) => candidate.key === property)?.label ?? property;
  }

  protected pickFilterProperty(property: FilterableProperty): void {
    this.filterPanelProperty.set(property);

    if (property === 'grnDate') {
      const existing = this.dateRangeFilter();
      this.filterPanelDateFrom.set(existing?.from ?? '');
      this.filterPanelDateTo.set(existing?.to ?? '');
      this.filterPanelStep.set('dateRange');
      return;
    }

    if (property === 'supplierName') {
      const existing = this.propertyFilters().find((filter) => filter.property === 'supplierName');
      this.filterPanelTextValue.set(existing?.value ?? '');
      this.filterPanelStep.set('text');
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

  protected onFilterPanelTextValueChange(value: string): void {
    this.filterPanelTextValue.set(value);
  }

  protected applyTextFilter(): void {
    const property = this.filterPanelProperty();
    const value = this.filterPanelTextValue().trim();
    if (!property) return;

    this.propertyFilters.update((filters) => filters.filter((filter) => filter.property !== property));
    if (value) {
      this.propertyFilters.update((filters) => [...filters, { property, label: this.filterPropertyLabel(property), value, valueLabel: value }]);
    }

    this.currentPage.set(1);
    this.filterPanelOpen.set(false);
    this.refresh();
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

  // Exports every row matching the current search/filters (not just the current page) by making a
  // one-off fetch sized to the full matching count, rather than exporting only what happens to be
  // on screen.
  protected async exportToCsv(): Promise<void> {
    const total = this.totalCount();
    if (total === 0) return;

    const result = await firstValueFrom(
      this.grnService.listGrns({
        filters: this.currentFilters(),
        sortColumn: this.sortKey(),
        sortDirection: this.sortDirection(),
        page: 1,
        pageSize: total,
      }),
    );

    const headers = [
      'GRN No',
      'GRN Date',
      'Supplier',
      'QTY (Kgs)',
      'Supplier Invoice No',
      'Purchase Invoice No',
      'Status',
      'Payment',
      'Purchase Invoice Status',
      'Grand Total',
    ];
    const rows = result.items.map((item) => [
      item.grnNo,
      new Date(item.grnDate).toLocaleDateString(),
      item.supplierName,
      item.totalQuantity.toFixed(3),
      item.supplierInvoiceNo ?? '',
      item.purchaseInvoiceNo ?? '',
      this.statusLabel(item.grnStatus),
      item.paymentStatus,
      this.purchaseInvoiceStatusLabel(item.purchaseInvoiceStatus),
      item.grandTotal.toFixed(2),
    ]);

    downloadCsv(`grns-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (this.filterPanelOpen() && !target.closest('.org-list-toolbar__search')) this.filterPanelOpen.set(false);
    if (this.pendingFilterPanelOpen() && !target.closest('.org-list-toolbar__search')) this.pendingFilterPanelOpen.set(false);
  }

  // ---- Pending tab ----

  private refreshPending(): void {
    this.pendingRefetch$.next();
  }

  protected onPendingSearchTermChange(value: string): void {
    this.pendingSearchTerm.set(value);
    this.pendingCurrentPage.set(1);
    this.refreshPending();
  }

  protected onPendingSearchFocus(): void {
    if (!this.pendingFilterPanelOpen()) this.openPendingFilterPanel('search');
  }

  protected clearPendingFilters(): void {
    this.pendingSearchTerm.set('');
    this.pendingDateRangeFilter.set(null);
    this.pendingSupplierNameFilter.set(null);
    this.pendingCurrentPage.set(1);
    this.refreshPending();
  }

  protected openPendingFilterPanel(anchor: 'search' | 'button' = 'button'): void {
    this.pendingFilterPanelAnchor.set(anchor);
    const existing = this.pendingDateRangeFilter();
    this.pendingFilterPanelDateFrom.set(existing?.from ?? '');
    this.pendingFilterPanelDateTo.set(existing?.to ?? '');
    this.pendingFilterPanelSupplierName.set(this.pendingSupplierNameFilter() ?? '');
    this.pendingFilterPanelOpen.set(true);
  }

  protected closePendingFilterPanel(): void {
    this.pendingFilterPanelOpen.set(false);
  }

  protected onPendingFilterPanelDateFromChange(value: string): void {
    this.pendingFilterPanelDateFrom.set(value);
  }

  protected onPendingFilterPanelDateToChange(value: string): void {
    this.pendingFilterPanelDateTo.set(value);
  }

  protected onPendingFilterPanelSupplierNameChange(value: string): void {
    this.pendingFilterPanelSupplierName.set(value);
  }

  protected applyPendingFilters(): void {
    const from = this.pendingFilterPanelDateFrom();
    const to = this.pendingFilterPanelDateTo();
    this.pendingDateRangeFilter.set(from || to ? { from, to } : null);
    this.pendingSupplierNameFilter.set(this.pendingFilterPanelSupplierName().trim() || null);
    this.pendingCurrentPage.set(1);
    this.pendingFilterPanelOpen.set(false);
    this.refreshPending();
  }

  protected removePendingDateRangeFilter(): void {
    this.pendingDateRangeFilter.set(null);
    this.pendingCurrentPage.set(1);
    this.refreshPending();
  }

  protected removePendingSupplierNameFilter(): void {
    this.pendingSupplierNameFilter.set(null);
    this.pendingCurrentPage.set(1);
    this.refreshPending();
  }

  protected togglePendingSort(column: PendingColumnDef): void {
    if (!column.sortable) return;
    if (this.pendingSortKey() === column.key) {
      this.pendingSortDirection.update((direction) => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      this.pendingSortKey.set(column.key);
      this.pendingSortDirection.set('asc');
    }
    this.refreshPending();
  }

  protected goToPendingPreviousPage(): void {
    this.pendingCurrentPage.update((page) => Math.max(1, page - 1));
    this.refreshPending();
  }

  protected goToPendingNextPage(): void {
    this.pendingCurrentPage.update((page) => Math.min(this.pendingTotalPages(), page + 1));
    this.refreshPending();
  }

  protected openPendingPreferences(): void {
    this.pendingDraftWrapLines.set(this.pendingWrapLines());
    this.pendingDraftStripedRows.set(this.pendingStripedRows());
    this.pendingDraftPageSize.set(this.pendingPageSize());
    this.pendingPreferencesOpen.set(true);
  }

  protected closePendingPreferences(): void {
    this.pendingPreferencesOpen.set(false);
  }

  protected applyPendingPreferences(): void {
    this.pendingWrapLines.set(this.pendingDraftWrapLines());
    this.pendingStripedRows.set(this.pendingDraftStripedRows());
    const pageSizeChanged = this.pendingPageSize() !== this.pendingDraftPageSize();
    this.pendingPageSize.set(this.pendingDraftPageSize());
    this.pendingPreferencesOpen.set(false);
    if (pageSizeChanged) {
      this.pendingCurrentPage.set(1);
      this.refreshPending();
    }
  }

  // Same full-matching-set export approach as exportToCsv(), for the Pending tab's gate entries.
  protected async exportPendingToCsv(): Promise<void> {
    const total = this.pendingTotalCount();
    if (total === 0) return;

    const result = await firstValueFrom(
      this.grnService.listEligibleGateEntries({
        search: this.pendingSearchTerm().trim() || undefined,
        supplierName: this.pendingSupplierNameFilter() ?? undefined,
        sortColumn: this.pendingSortKey(),
        sortDirection: this.pendingSortDirection(),
        page: 1,
        pageSize: total,
      }),
    );

    const headers = ['Gate Entry No', 'Entry Date', 'Vehicle No', 'Supplier', 'Gross Wt', 'Tare Wt', 'Net Wt'];
    const rows = result.items.map((entry) => [
      entry.gateEntryNo,
      new Date(entry.entryDateTime).toLocaleDateString(),
      entry.vehicleNo,
      entry.supplierName ?? '',
      entry.grossWeight ?? '',
      entry.tareWeight ?? '',
      entry.netWeight ?? '',
    ]);

    downloadCsv(`grn-pending-gate-entries-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const csvContent = [headers.map(escapeCell).join(','), ...rows.map((row) => row.map((cell) => escapeCell(String(cell))).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
