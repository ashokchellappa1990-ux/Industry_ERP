export type GateEntryType = 'DISPATCH' | 'RAW_MATERIAL';
export type GateEntryStatus = 'WAITING' | 'INSIDE_FACTORY' | 'LOADING' | 'COMPLETED' | 'EXITED';
export type GateEntryTransportMode = 'ROAD' | 'RAIL' | 'AIR' | 'COURIER' | 'OWN_VEHICLE' | 'THIRD_PARTY';
export type GateEntryDispatchType = 'CUSTOMER_DISPATCH' | 'STOCK_TRANSFER' | 'PURCHASE_RETURN' | 'PRODUCTION_TRANSFER' | 'JOB_WORK' | 'OTHERS';
export type GateEntryStatusAction = 'move-inside' | 'start-loading' | 'complete' | 'exit';

export interface GateEntryItemInput {
  itemId: string;
  quantity?: number;
  uomId?: string;
}

export interface CreateGateEntryRequest {
  organizationId: string;
  branchId: string;
  entryType: GateEntryType;
  gateEntryNo?: string;
  entryDateTime?: string;
  securityOfficer?: string;
  vehicleId: string;
  vehicleTypeId?: string;
  transportCompanyId?: string;
  transportMode?: GateEntryTransportMode;
  trailerNumber?: string;
  containerNumber?: string;
  dispatchType?: GateEntryDispatchType;
  customerId?: string;
  deliveryAddress?: string;
  supplierId?: string;
  itemCategoryId?: string;
  driverName?: string;
  driverMobile?: string;
  driverLicenseNo?: string;
  helperName?: string;
  helperMobile?: string;
  vehicleCapacity?: number;
  expectedLoadWeight?: number;
  sealNumber?: string;
  gpsAvailable?: boolean;
  purpose?: string;
  expectedExitTime?: string;
  loadingBay?: string;
  remarks?: string;
  currencyMasterId?: string;
  items?: GateEntryItemInput[];
}

export type UpdateGateEntryRequest = CreateGateEntryRequest;

export interface GateEntryEditItem {
  itemId: string;
  quantity: number | null;
  uomId: string | null;
}

/** Raw-id detail for the Setup page's edit mode. */
export interface GateEntryEditDetail {
  id: string;
  organizationId: string;
  branchId: string;
  entryType: GateEntryType;
  gateEntryNo: string;
  entryDateTime: string;
  securityOfficer: string | null;
  vehicleId: string;
  vehicleTypeId: string | null;
  transportCompanyId: string | null;
  transportMode: GateEntryTransportMode | null;
  trailerNumber: string | null;
  containerNumber: string | null;
  dispatchType: GateEntryDispatchType | null;
  customerId: string | null;
  deliveryAddress: string | null;
  supplierId: string | null;
  itemCategoryId: string | null;
  driverName: string | null;
  driverMobile: string | null;
  driverLicenseNo: string | null;
  helperName: string | null;
  helperMobile: string | null;
  vehicleCapacity: number | null;
  expectedLoadWeight: number | null;
  sealNumber: string | null;
  gpsAvailable: boolean;
  purpose: string | null;
  expectedExitTime: string | null;
  loadingBay: string | null;
  remarks: string | null;
  currencyMasterId: string | null;
  gateEntryStatus: GateEntryStatus;
  items: GateEntryEditItem[];
}

export interface GateEntryAuditEntry {
  id: string;
  action: string;
  previousStatus: GateEntryStatus | null;
  newStatus: GateEntryStatus | null;
  performedByName: string | null;
  performedAt: string;
  remarks: string | null;
}

export interface GateEntryViewItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number | null;
  uomCode: string | null;
}

/** Fully name-resolved, read-only detail - everything the View page shows. */
export interface GateEntryViewDetail extends Omit<GateEntryEditDetail, 'items'> {
  organizationName: string;
  organizationCode: string;
  branchName: string;
  vehicleNo: string;
  vehicleTypeName: string | null;
  transportCompanyName: string | null;
  customerName: string | null;
  supplierName: string | null;
  itemCategoryName: string | null;
  currencyCode: string | null;
  currencySymbol: string | null;
  items: GateEntryViewItem[];
  auditHistory: GateEntryAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

/** A gate entry row for the list page. */
export interface GateEntryListItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  entryType: GateEntryType;
  gateEntryNo: string;
  entryDateTime: string;
  vehicleId: string;
  vehicleNo: string;
  transportCompanyId: string | null;
  transportCompanyName: string | null;
  customerId: string | null;
  customerName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  gateEntryStatus: GateEntryStatus;
  createdAt: string;
  hasFirstWeighment: boolean;
  hasSecondWeighment: boolean;
}

export interface GateEntryListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  entryType?: GateEntryType;
  gateEntryStatus?: GateEntryStatus;
  entryDateFrom?: string;
  entryDateTo?: string;
}

export type GateEntryListSortColumn = 'gateEntryNo' | 'entryDateTime' | 'vehicleNo' | 'gateEntryStatus' | 'createdAt';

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

/** The fixed lifecycle, in the exact order the gate entry moves through it. */
export const GATE_ENTRY_STATUS_SEQUENCE: { status: GateEntryStatus; label: string; action: GateEntryStatusAction | null }[] = [
  { status: 'WAITING', label: 'Waiting', action: null },
  { status: 'INSIDE_FACTORY', label: 'Inside Factory', action: 'move-inside' },
  { status: 'LOADING', label: 'Loading', action: 'start-loading' },
  { status: 'COMPLETED', label: 'Loading Completed', action: 'complete' },
  { status: 'EXITED', label: 'Exited', action: 'exit' },
];
