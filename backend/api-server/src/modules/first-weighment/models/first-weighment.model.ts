import type { EntryType, GateEntryStatus } from '../../gate-entry/models/gate-entry.model';

/** A gate entry that has no first weighment recorded yet, for the "new" screen's vehicle picker. */
export interface FirstWeighmentEligibleGateEntry {
  id: string;
  gateEntryNo: string;
  entryType: EntryType;
  entryDateTime: Date;
  vehicleNo: string;
  branchId: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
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
  createdAt: Date;
}

export interface FirstWeighmentListFilters {
  entryType?: EntryType;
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
  entryType: EntryType;
  entryDateTime: Date;
  vehicleNo: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
  weighmentNo: string;
  tareWeight: number | null;
  grossWeight: number | null;
  operator: string | null;
  createdAt: Date;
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
  performedAt: Date;
  remarks: string | null;
}

/** Everything needed to render the View page and the printable token for one recorded first
 * weighment - the weighment row plus the gate entry/org/master display names it resolves to. */
export interface FirstWeighmentDetail {
  id: string;
  gateEntryId: string;
  gateEntryNo: string;
  entryType: EntryType;
  entryDateTime: Date;
  organizationId: string;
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
  createdAt: Date;
}
