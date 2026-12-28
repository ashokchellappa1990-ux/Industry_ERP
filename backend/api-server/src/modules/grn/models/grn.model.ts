export type GrnSourceType = 'MANUAL' | 'GATE_ENTRY';
export type GrnStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';
export type GrnPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type GrnFreightPaidBy = 'SUPPLIER' | 'SELF';
export type GrnActionInput = 'post' | 'cancel';

/** A completed inbound (RAW_MATERIAL) gate entry with both weighments recorded, not yet
 * converted into a GRN - for the "From Gate Entry" create flow's picker. */
export interface GrnEligibleGateEntry {
  id: string;
  gateEntryNo: string;
  entryDateTime: Date;
  vehicleId: string;
  vehicleNo: string;
  supplierId: string | null;
  supplierName: string | null;
  transportCompanyId: string | null;
  transportCompanyName: string | null;
  weightSlipRefNumber: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number | null;
  netWeightAsPerBill: number | null;
  itemId: string | null;
  itemName: string | null;
  itemGstRatePercent: number | null;
  inventoryMovementStorageLocationId: string | null;
  storageLocationName: string | null;
  /** The warehouse the weighment's storage location belongs to, if any - lets the GRN default its
   * own warehouse from the weighment instead of asking the user to pick one again. */
  warehouseId: string | null;
  warehouseName: string | null;
}

export const GRN_ELIGIBLE_GATE_ENTRY_SORTABLE_COLUMNS = {
  gateEntryNo: 'ge.gate_entry_no',
  entryDateTime: 'ge.entry_date_time',
  vehicleNo: 'v.vehicle_no',
  supplierName: 's.supplier_name',
  grossWeight: 'fw.gross_weight',
  tareWeight: 'sw.tare_weight',
  netWeight: 'sw.net_weight',
} as const;

export type GrnEligibleGateEntrySortColumn = keyof typeof GRN_ELIGIBLE_GATE_ENTRY_SORTABLE_COLUMNS;

export type GrnPurchaseInvoiceStatus = 'NOT_POSTED' | 'POSTED' | 'CANCELLED';

export interface GrnListItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  sourceType: GrnSourceType;
  gateEntryId: string | null;
  gateEntryNo: string | null;
  grnNo: string;
  grnDate: Date;
  supplierId: string;
  supplierName: string;
  warehouseId: string | null;
  warehouseName: string | null;
  grnStatus: GrnStatus;
  paymentStatus: GrnPaymentStatus;
  purchaseInvoiceStatus: GrnPurchaseInvoiceStatus;
  supplierInvoiceNo: string | null;
  purchaseInvoiceNo: string | null;
  totalQuantity: number;
  grandTotal: number;
  createdAt: Date;
}

export interface GrnListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  supplierId?: string;
  supplierName?: string;
  sourceType?: GrnSourceType;
  grnStatus?: GrnStatus;
  paymentStatus?: GrnPaymentStatus;
  purchaseInvoiceStatus?: GrnPurchaseInvoiceStatus;
  grnDateFrom?: string;
  grnDateTo?: string;
}

export const GRN_LIST_SORTABLE_COLUMNS = {
  grnNo: 'g.grn_no',
  grnDate: 'g.grn_date',
  supplierName: 's.supplier_name',
  grnStatus: 'g.grn_status',
  grandTotal: 'g.grand_total',
  createdAt: 'g.created_at',
} as const;

export type GrnListSortColumn = keyof typeof GRN_LIST_SORTABLE_COLUMNS;

export interface GrnListQuery {
  filters: GrnListFilters;
  sortColumn: GrnListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface GrnListResult {
  items: GrnListItem[];
  totalCount: number;
}

export interface GrnSummaryCounts {
  total: number;
  draft: number;
  posted: number;
  cancelled: number;
  unpaid: number;
}

/** DRAFT -> POSTED only when posting; cancel is allowed from either DRAFT or POSTED, so it is not
 * expressed in this single-"from" map - see grn.service.ts transitionStatus. */
export const GRN_POST_TRANSITION: { from: GrnStatus; to: GrnStatus } = { from: 'DRAFT', to: 'POSTED' };
