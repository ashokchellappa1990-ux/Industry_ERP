export type EntryType = 'DISPATCH' | 'RAW_MATERIAL';
export type GateEntryStatus = 'WAITING' | 'INSIDE_FACTORY' | 'LOADING' | 'COMPLETED' | 'EXITED';
export type TransportMode = 'ROAD' | 'RAIL' | 'AIR' | 'COURIER' | 'OWN_VEHICLE' | 'THIRD_PARTY';
export type DispatchType = 'CUSTOMER_DISPATCH' | 'STOCK_TRANSFER' | 'PURCHASE_RETURN' | 'PRODUCTION_TRANSFER' | 'JOB_WORK' | 'OTHERS';
export type GateEntryActionInput = 'move-inside' | 'start-loading' | 'complete' | 'exit';

/** A gate entry row for the list page, with organization/branch/vehicle and the applicable
 * party (customer for Dispatch, supplier for RawMaterial) resolved for display. */
export interface GateEntryListItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  entryType: EntryType;
  gateEntryNo: string;
  entryDateTime: Date;
  vehicleId: string;
  vehicleNo: string;
  transportCompanyId: string | null;
  transportCompanyName: string | null;
  customerId: string | null;
  customerName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  gateEntryStatus: GateEntryStatus;
  createdAt: Date;
  hasFirstWeighment: boolean;
  hasSecondWeighment: boolean;
}

export interface GateEntryListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  entryType?: EntryType;
  gateEntryStatus?: GateEntryStatus;
  entryDateFrom?: string;
  entryDateTo?: string;
}

export const GATE_ENTRY_LIST_SORTABLE_COLUMNS = {
  gateEntryNo: 'ge.gate_entry_no',
  entryDateTime: 'ge.entry_date_time',
  vehicleNo: 'v.vehicle_no',
  gateEntryStatus: 'ge.gate_entry_status',
  createdAt: 'ge.created_at',
} as const;

export type GateEntryListSortColumn = keyof typeof GATE_ENTRY_LIST_SORTABLE_COLUMNS;

export interface GateEntryListQuery {
  filters: GateEntryListFilters;
  sortColumn: GateEntryListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface GateEntryListResult {
  items: GateEntryListItem[];
  totalCount: number;
}

export interface GateEntrySummaryCounts {
  total: number;
  waiting: number;
  insideFactory: number;
  loading: number;
  completed: number;
  exited: number;
}

/** The fixed lifecycle: Dispatch starts at WAITING, RawMaterial starts at INSIDE_FACTORY (a
 * loaded vehicle has no "waiting to be let in empty" step) - both then move forward in this
 * exact order, one step at a time, never skipping or reversing. */
export const GATE_ENTRY_STATUS_TRANSITIONS: Record<GateEntryActionInput, { from: GateEntryStatus; to: GateEntryStatus }> = {
  'move-inside': { from: 'WAITING', to: 'INSIDE_FACTORY' },
  'start-loading': { from: 'INSIDE_FACTORY', to: 'LOADING' },
  complete: { from: 'LOADING', to: 'COMPLETED' },
  exit: { from: 'COMPLETED', to: 'EXITED' },
};
