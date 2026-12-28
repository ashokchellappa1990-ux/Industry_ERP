export type GrnSourceType = 'MANUAL' | 'GATE_ENTRY';
export type GrnStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';
export type GrnPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type GrnFreightPaidBy = 'SUPPLIER' | 'SELF';
export type GrnStatusAction = 'post' | 'cancel';

// Display-only relabeling - a GRN is created already "final" from the user's point of view (there
// is no separate save-as-draft step), so the underlying DRAFT status reads as "Submitted"
// everywhere it's shown. The backend enum/column itself is untouched.
export const GRN_STATUS_LABELS: Record<GrnStatus, string> = {
  DRAFT: 'Submitted',
  POSTED: 'Posted',
  CANCELLED: 'Cancelled',
};

/** A completed inbound (RAW_MATERIAL) gate entry with both weighments recorded, not yet
 * converted into a GRN - for the "From Gate Entry" create flow's picker. */
export interface GrnEligibleGateEntry {
  id: string;
  gateEntryNo: string;
  entryDateTime: string;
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
  warehouseId: string | null;
  warehouseName: string | null;
}

export interface GrnEligibleGateEntryResult {
  items: GrnEligibleGateEntry[];
  totalCount: number;
}

export type GrnEligibleGateEntrySortColumn = 'gateEntryNo' | 'entryDateTime' | 'vehicleNo' | 'supplierName' | 'grossWeight' | 'tareWeight' | 'netWeight';

export interface GrnEligibleGateEntryQuery {
  search?: string;
  supplierName?: string;
  sortColumn: GrnEligibleGateEntrySortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface GrnItemInput {
  itemId: string;
  quantity: number;
  uomId?: string;
  purchaseRate: number;
  taxPercent?: number;
}

export interface CreateGrnRequest {
  organizationId: string;
  branchId: string;
  sourceType: GrnSourceType;
  gateEntryId?: string;
  grnNo?: string;
  grnDate?: string;
  supplierId: string;
  warehouseId?: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  supplierPoNo?: string;
  supplierInvoiceValue?: number;
  vehicleId?: string;
  transportCompanyId?: string;
  lrDocketNo?: string;
  ewayBillNo?: string;
  freightAmount?: number;
  freightPaidBy?: GrnFreightPaidBy;
  transitPassRefNo?: string;
  transitPassQty?: number;
  transitPassValue?: number;
  paymentStatus?: GrnPaymentStatus;
  amountPaid?: number;
  paymentMode?: string;
  paymentReference?: string;
  paymentDate?: string;
  paymentTerms?: string;
  creditDays?: number;
  paymentDueDate?: string;
  otherCharges?: number;
  roundOff?: number;
  notes?: string;
  items: GrnItemInput[];
}

export type UpdateGrnRequest = CreateGrnRequest;

export interface GrnEditItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uomId: string | null;
  uomCode: string | null;
  purchaseRate: number;
  taxPercent: number;
  lineAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface GrnEditDetail {
  id: string;
  organizationId: string;
  branchId: string;
  sourceType: GrnSourceType;
  gateEntryId: string | null;
  grnNo: string;
  grnDate: string;
  supplierId: string;
  warehouseId: string | null;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: string | null;
  supplierPoNo: string | null;
  supplierInvoiceValue: number | null;
  weightSlipRefNumber: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number | null;
  netWeightAsPerBill: number | null;
  vehicleId: string | null;
  transportCompanyId: string | null;
  lrDocketNo: string | null;
  ewayBillNo: string | null;
  freightAmount: number;
  freightPaidBy: GrnFreightPaidBy | null;
  transitPassRefNo: string | null;
  transitPassQty: number | null;
  transitPassValue: number | null;
  paymentStatus: GrnPaymentStatus;
  amountPaid: number;
  paymentMode: string | null;
  paymentReference: string | null;
  paymentDate: string | null;
  paymentTerms: string | null;
  creditDays: number | null;
  paymentDueDate: string | null;
  subtotalAmount: number;
  taxAmount: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  notes: string | null;
  grnStatus: GrnStatus;
  items: GrnEditItem[];
}

export interface GrnAuditEntry {
  id: string;
  action: string;
  previousStatus: GrnStatus | null;
  newStatus: GrnStatus | null;
  performedByName: string | null;
  performedAt: string;
  remarks: string | null;
}

export interface GrnViewDetail extends GrnEditDetail {
  organizationName: string;
  organizationCode: string;
  branchName: string;
  supplierName: string;
  supplierGstin: string | null;
  supplierContactPerson: string | null;
  supplierContactMobile: string | null;
  warehouseName: string | null;
  gateEntryNo: string | null;
  vehicleNo: string | null;
  transportCompanyName: string | null;
  invoiceValueMismatch: boolean;
  balancePayable: number;
  auditHistory: GrnAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type GrnPurchaseInvoiceStatus = 'NOT_POSTED' | 'POSTED' | 'CANCELLED';

export const GRN_PURCHASE_INVOICE_STATUS_LABELS: Record<GrnPurchaseInvoiceStatus, string> = {
  NOT_POSTED: 'Not Posted',
  POSTED: 'Posted',
  CANCELLED: 'Cancelled',
};

/** A GRN row for the list page. */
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
  grnDate: string;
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
  createdAt: string;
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

export type GrnListSortColumn = 'grnNo' | 'grnDate' | 'supplierName' | 'grnStatus' | 'grandTotal' | 'createdAt';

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
