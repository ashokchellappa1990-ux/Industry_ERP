import type { EntryType, GateEntryStatus } from '../../gate-entry/models/gate-entry.model';

/** A gate entry that already has a first weighment but no second weighment yet, for the "new"
 * screen's vehicle picker. */
export interface SecondWeighmentEligibleGateEntry {
  id: string;
  gateEntryNo: string;
  entryType: EntryType;
  entryDateTime: Date;
  vehicleNo: string;
  customerName: string | null;
  supplierName: string | null;
  transportCompanyName: string | null;
  gateEntryStatus: GateEntryStatus;
}

export type ApprovalStatus = 'NOT_REQUIRED' | 'PENDING';

export interface SecondWeighment {
  id: string;
  gateEntryId: string;
  weighmentNo: string;
  weighbridgeId: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number;
  operator: string | null;
  toleranceExceeded: boolean;
  approvalStatus: ApprovalStatus;
  remarks: string | null;
  createdAt: Date;
}

export interface SecondWeighmentListFilters {
  entryType?: EntryType;
  search?: string;
  arrivalFrom?: string;
  arrivalTo?: string;
}

export interface SecondWeighmentListQuery {
  filters: SecondWeighmentListFilters;
  page: number;
  pageSize: number;
}

export interface SecondWeighmentEligibleListResult {
  items: SecondWeighmentEligibleGateEntry[];
  totalCount: number;
}

/** A row for the Completed tab - the recorded weighment plus the gate entry context it belongs to. */
export interface SecondWeighmentCompletedListItem {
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
  netWeight: number;
  operator: string | null;
  createdAt: Date;
}

export interface SecondWeighmentCompletedListResult {
  items: SecondWeighmentCompletedListItem[];
  totalCount: number;
}

export interface SecondWeighmentSummaryCounts {
  todayCount: number;
  todayNetWeightSum: number;
  pendingCount: number;
  completedCount: number;
}

export interface SecondWeighmentAuditEntry {
  id: string;
  action: string;
  performedByName: string | null;
  performedAt: Date;
  remarks: string | null;
}

/** Everything needed to render the View page and the printable token for one recorded second
 * weighment - the weighment row plus the gate entry/org/master display names it resolves to. */
export interface SecondWeighmentDetail {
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
  netWeight: number;
  operator: string | null;
  toleranceExceeded: boolean;
  approvalStatus: ApprovalStatus;
  remarks: string | null;
  auditHistory: SecondWeighmentAuditEntry[];
  createdAt: Date;
}
