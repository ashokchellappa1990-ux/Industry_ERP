import type { GateEntryStatus, GateEntryType } from './gate-entry.model';

/** A gate entry with no first weighment recorded yet, for the "new" screen's vehicle picker. */
export interface FirstWeighmentEligibleGateEntry {
  id: string;
  gateEntryNo: string;
  entryType: GateEntryType;
  entryDateTime: string;
  vehicleNo: string;
  branchId: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
}

export interface CreateFirstWeighmentRequest {
  gateEntryId: string;
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  supplierSlipNetWeight?: number;
  weightSlipRefNumber?: string;
  inventoryMovementStorageLocationId?: string;
  itemId?: string;
  remarks?: string;
}

export interface FirstWeighment {
  id: string;
  gateEntryId: string;
  weighmentNo: string;
  weighbridgeId: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  operator: string | null;
  supplierSlipNetWeight: number | null;
  weightSlipRefNumber: string | null;
  inventoryMovementStorageLocationId: string | null;
  itemId: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface FirstWeighmentListFilters {
  entryType?: GateEntryType;
  search?: string;
  arrivalFrom?: string;
  arrivalTo?: string;
}

export interface FirstWeighmentListQuery {
  filters: FirstWeighmentListFilters;
  page: number;
  pageSize: number;
}

export interface FirstWeighmentEligibleListResult {
  items: FirstWeighmentEligibleGateEntry[];
  totalCount: number;
}

/** A row for the Completed tab - the recorded weighment plus the gate entry context it belongs to. */
export interface FirstWeighmentCompletedListItem {
  id: string;
  gateEntryId: string;
  gateEntryNo: string;
  entryType: GateEntryType;
  entryDateTime: string;
  vehicleNo: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
  weighmentNo: string;
  tareWeight: number | null;
  grossWeight: number | null;
  operator: string | null;
  createdAt: string;
}

export interface FirstWeighmentCompletedListResult {
  items: FirstWeighmentCompletedListItem[];
  totalCount: number;
}

export interface FirstWeighmentSummaryCounts {
  todayCount: number;
  todayWeightSum: number;
  pendingCount: number;
  completedCount: number;
}

export interface FirstWeighmentAuditEntry {
  id: string;
  action: string;
  performedByName: string | null;
  performedAt: string;
  remarks: string | null;
}

/** Everything needed to render the View/Edit pages and the printable token for one recorded
 * first weighment. */
export interface FirstWeighmentDetail {
  id: string;
  gateEntryId: string;
  gateEntryNo: string;
  entryType: GateEntryType;
  entryDateTime: string;
  branchId: string;
  vehicleNo: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
  organizationName: string;
  weighmentNo: string;
  weighbridgeId: string | null;
  weighbridgeName: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  operator: string | null;
  supplierSlipNetWeight: number | null;
  weightSlipRefNumber: string | null;
  inventoryMovementStorageLocationId: string | null;
  storageLocationName: string | null;
  itemId: string | null;
  itemName: string | null;
  remarks: string | null;
  auditHistory: FirstWeighmentAuditEntry[];
  createdAt: string;
}

export interface UpdateFirstWeighmentRequest {
  weighbridgeId?: string;
  tareWeight?: number;
  grossWeight?: number;
  operator?: string;
  supplierSlipNetWeight?: number;
  weightSlipRefNumber?: string;
  inventoryMovementStorageLocationId?: string;
  itemId?: string;
  remarks?: string;
}
