import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { SecondWeighmentService } from '../../../../core/services/second-weighment.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { HoverCardPositionDirective } from '../../../../shared/directives/hover-card-position.directive';
import type { SecondWeighmentCompletedListItem, SecondWeighmentEligibleGateEntry } from '../../../../shared/models/second-weighment.model';
import type { GateEntryStatus, GateEntryType } from '../../../../shared/models/gate-entry.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { readStoredColumnVisibility, writeStoredColumnVisibility } from '../../../../shared/utilities/list-preferences.util';

type ListTab = 'pending' | 'completed';

interface DateRangeFilter {
  from: string;
  to: string;
}

interface ColumnDef {
  key: string;
  label: string;
  width: string;
}

const ENTRY_TYPE_OPTIONS: { value: GateEntryType; label: string; hint: string }[] = [
  { value: 'DISPATCH', label: 'Sales (Dispatch)', hint: 'Outgoing vehicles carrying goods out to a customer or another location.' },
  { value: 'RAW_MATERIAL', label: 'Purchase (Raw Material)', hint: 'Incoming vehicles bringing raw material in from a supplier.' },
];

const STATUS_LABELS: Record<GateEntryStatus, string> = {
  WAITING: 'Waiting',
  INSIDE_FACTORY: 'Inside Factory',
  LOADING: 'Loading',
  COMPLETED: 'Loading Completed',
  EXITED: 'Exited',
};

const PENDING_COLUMNS: ColumnDef[] = [
  { key: 'gateEntryNo', label: 'Gate Entry No', width: '1.2fr' },
  { key: 'vehicleNo', label: 'Vehicle No', width: '140px' },
  { key: 'party', label: 'Party', width: '1.4fr' },
  { key: 'entryDateTime', label: 'Arrival Time', width: '160px' },
  { key: 'gateEntryStatus', label: 'Status', width: '170px' },
];

const COMPLETED_COLUMNS: ColumnDef[] = [
  { key: 'gateEntryNo', label: 'Gate Entry No', width: '1.1fr' },
  { key: 'vehicleNo', label: 'Vehicle No', width: '130px' },
  { key: 'party', label: 'Party', width: '1.3fr' },
  { key: 'weighmentNo', label: 'Weighment No', width: '1fr' },
  { key: 'netWeight', label: 'Net (Kg)', width: '120px' },
  { key: 'gateEntryStatus', label: 'Status', width: '170px' },
  { key: 'createdAt', label: 'Recorded At', width: '150px' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const COLUMN_VISIBILITY_STORAGE_KEY = 'erp.list-columns.second-weighment';

@Component({
  selector: 'app-second-weighment-list-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent, ModalComponent, HoverCardPositionDirective],
  templateUrl: './second-weighment-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondWeighmentListPage {
  private readonly secondWeighmentService = inject(SecondWeighmentService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canCreate = computed(() => this.permissionService.can('SECOND_WEIGHMENT', 'CREATE'));
  protected readonly canEdit = computed(() => this.permissionService.can('SECOND_WEIGHMENT', 'EDIT'));

  protected readonly entryTypeOptions = ENTRY_TYPE_OPTIONS;
  protected readonly pendingColumns = PENDING_COLUMNS;
  protected readonly completedColumns = COMPLETED_COLUMNS;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;

  protected readonly selectedEntryType = signal<GateEntryType>('DISPATCH');
  protected readonly activeTab = signal<ListTab>('pending');

  protected readonly pendingItems = signal<SecondWeighmentEligibleGateEntry[]>([]);
  protected readonly completedItems = signal<SecondWeighmentCompletedListItem[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly todayCount = signal(0);
  protected readonly todayNetWeightSum = signal(0);
  protected readonly pendingCount = signal(0);
  protected readonly completedCount = signal(0);

  protected readonly searchTerm = signal('');
  protected readonly dateRangeFilter = signal<DateRangeFilter | null>(null);
  protected readonly expandedId = signal<string | null>(null);

  protected readonly filterPanelOpen = signal(false);
  protected readonly filterPanelDateFrom = signal('');
  protected readonly filterPanelDateTo = signal('');

  protected readonly columnVisibility = signal<Record<string, boolean>>(
    readStoredColumnVisibility(
      COLUMN_VISIBILITY_STORAGE_KEY,
      Object.fromEntries([...PENDING_COLUMNS, ...COMPLETED_COLUMNS].map((column) => [column.key, true])),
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

  protected readonly activeEntryTypeLabel = computed(() => this.entryTypeOptions.find((option) => option.value === this.selectedEntryType())?.label ?? '');

  // Second Weighment is always recorded after loading (Dispatch, gross) or after unloading (Raw
  // Material, tare) - the opposite leg of what First Weighment captures, matching the same
  // entryType-dependent field the "new" page already makes required (second-weighment-new.ts).
  // Net weight itself is always meaningful regardless of entry type, so the stat card and the
  // Completed tab's weight column both report net weight uniformly rather than switching field.
  protected readonly actionLabel = computed(() => (this.selectedEntryType() === 'DISPATCH' ? 'Record Gross Weight' : 'Record Tare Weight'));
  protected readonly partyColumnLabel = computed(() => (this.selectedEntryType() === 'DISPATCH' ? 'Customer' : 'Supplier'));

  protected readonly hasFiltersApplied = computed(() => !!this.searchTerm() || !!this.dateRangeFilter());

  protected readonly activeColumns = computed(() => (this.activeTab() === 'pending' ? this.pendingColumns : this.completedColumns));
  protected readonly visiblePendingColumns = computed(() => this.pendingColumns.filter((column) => this.columnVisibility()[column.key] ?? true));
  protected readonly visibleCompletedColumns = computed(() => this.completedColumns.filter((column) => this.columnVisibility()[column.key] ?? true));
  protected readonly pendingGridTemplateColumns = computed(() => `56px ${this.visiblePendingColumns().map((column) => column.width).join(' ')} 170px`);
  protected readonly completedGridTemplateColumns = computed(() => `56px ${this.visibleCompletedColumns().map((column) => column.width).join(' ')} 100px`);

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly rangeStart = computed(() => (this.totalCount() === 0 ? 0 : (this.currentPage() - 1) * this.pageSize() + 1));
  protected readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.totalCount()));

  private readonly refetch$ = new Subject<void>();

  constructor() {
    this.loadSummary();

    this.refetch$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          this.loading.set(true);
          this.loadError.set(null);
          return this.activeTab() === 'pending'
            ? this.secondWeighmentService.listEligibleGateEntries(this.currentQuery())
            : this.secondWeighmentService.listCompleted(this.currentQuery());
        }),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (result) => {
          if (this.activeTab() === 'pending') {
            this.pendingItems.set(result.items as SecondWeighmentEligibleGateEntry[]);
          } else {
            this.completedItems.set(result.items as SecondWeighmentCompletedListItem[]);
          }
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

  private currentQuery(page = this.currentPage(), pageSize = this.pageSize()) {
    const dateRange = this.dateRangeFilter();
    return {
      filters: {
        entryType: this.selectedEntryType(),
        search: this.searchTerm().trim() || undefined,
        arrivalFrom: dateRange?.from || undefined,
        arrivalTo: dateRange?.to || undefined,
      },
      page,
      pageSize,
    };
  }

  private loadSummary(): void {
    this.secondWeighmentService
      .getSummaryCounts(this.selectedEntryType())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => {
        this.todayCount.set(summary.todayCount);
        this.todayNetWeightSum.set(summary.todayNetWeightSum);
        this.pendingCount.set(summary.pendingCount);
        this.completedCount.set(summary.completedCount);
      });
  }

  private refresh(): void {
    this.refetch$.next();
  }

  protected onEntryTypeChange(entryType: GateEntryType): void {
    if (this.selectedEntryType() === entryType) return;
    this.selectedEntryType.set(entryType);
    this.currentPage.set(1);
    this.expandedId.set(null);
    this.loadSummary();
    this.refresh();
  }

  protected onTabChange(tab: ListTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    this.currentPage.set(1);
    this.expandedId.set(null);
    this.refresh();
  }

  protected toggleExpanded(id: string): void {
    this.expandedId.update((current) => (current === id ? null : id));
  }

  protected onSearchTermChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.refresh();
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.dateRangeFilter.set(null);
    this.currentPage.set(1);
    this.refresh();
  }

  protected openFilterPanel(): void {
    const existing = this.dateRangeFilter();
    this.filterPanelDateFrom.set(existing?.from ?? '');
    this.filterPanelDateTo.set(existing?.to ?? '');
    this.filterPanelOpen.set(true);
  }

  protected onSearchFocus(): void {
    if (!this.filterPanelOpen()) {
      this.openFilterPanel();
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

  protected goToPreviousPage(): void {
    this.currentPage.update((page) => Math.max(1, page - 1));
    this.refresh();
  }

  protected goToNextPage(): void {
    this.currentPage.update((page) => Math.min(this.totalPages(), page + 1));
    this.refresh();
  }

  protected partyName(item: { customerName: string | null; supplierName: string | null }): string {
    return item.customerName ?? item.supplierName ?? '—';
  }

  protected statusLabel(status: GateEntryStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  // The Completed tab's own "Status" is more useful as which weight this second weighment
  // recorded than the generic gate lifecycle status (still shown as-is on the Pending tab) -
  // Dispatch records Gross Weight second (after loading), Raw Material records Tare Weight second
  // (after unloading), matching the same entryType-dependent field the "new" page already makes
  // required.
  protected completedStatusLabel(item: SecondWeighmentCompletedListItem): string {
    return item.entryType === 'DISPATCH' ? 'Gross Weight Done' : 'Tare Weight Done';
  }

  protected columnLabel(column: ColumnDef): string {
    if (column.key === 'party') return this.partyColumnLabel();
    return column.label;
  }

  // Exports every row matching the current search/filters (not just the current page) by making a
  // one-off fetch sized to the full matching count, rather than exporting only what's on screen.
  protected async exportToCsv(): Promise<void> {
    const total = this.totalCount();
    if (total === 0) return;

    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const today = new Date().toISOString().slice(0, 10);

    if (this.activeTab() === 'pending') {
      const result = await firstValueFrom(this.secondWeighmentService.listEligibleGateEntries(this.currentQuery(1, total)));
      const headers = ['Gate Entry No', 'Vehicle No', this.partyColumnLabel(), 'Arrival Time', 'Status'];
      const rows = result.items.map((item) =>
        [item.gateEntryNo, item.vehicleNo, this.partyName(item), new Date(item.entryDateTime).toLocaleString(), this.statusLabel(item.gateEntryStatus)]
          .map((cell) => escapeCell(String(cell)))
          .join(','),
      );
      this.downloadCsv(headers, rows, `second-weighments-pending-${today}.csv`, escapeCell);
    } else {
      const result = await firstValueFrom(this.secondWeighmentService.listCompleted(this.currentQuery(1, total)));
      const headers = ['Gate Entry No', 'Vehicle No', this.partyColumnLabel(), 'Weighment No', 'Net (Kg)', 'Status', 'Recorded At'];
      const rows = result.items.map((item) =>
        [item.gateEntryNo, item.vehicleNo, this.partyName(item), item.weighmentNo, String(item.netWeight), this.completedStatusLabel(item), new Date(item.createdAt).toLocaleString()]
          .map((cell) => escapeCell(String(cell)))
          .join(','),
      );
      this.downloadCsv(headers, rows, `second-weighments-completed-${today}.csv`, escapeCell);
    }
  }

  private downloadCsv(headers: string[], rows: string[], filename: string, escapeCell: (value: string) => string): void {
    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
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

  protected async goToNewWeighment(): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments/new']);
  }

  protected async goToRecordWeighment(gateEntryId: string): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments/new'], { queryParams: { gateEntryId } });
  }

  protected async goToViewSecondWeighment(id: string): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments', id, 'view']);
  }

  protected async goToEditSecondWeighment(id: string): Promise<void> {
    await this.router.navigate(['/dashboard/second-weighments', id, 'edit']);
  }
}
