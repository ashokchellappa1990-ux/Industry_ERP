import type { EntryType, GateEntryStatus } from '../../../gate-entry/models/gate-entry.model';
import type {
  SecondWeighment,
  SecondWeighmentAuditEntry,
  SecondWeighmentCompletedListResult,
  SecondWeighmentDetail,
  SecondWeighmentEligibleListResult,
  SecondWeighmentListQuery,
  SecondWeighmentSummaryCounts,
} from '../../models/second-weighment.model';
import type { UpdateSecondWeighmentInput } from '../../types/second-weighment.types';

export interface GateEntryScopeCheck {
  id: string;
  organizationId: string;
  branchId: string;
  entryType: EntryType;
  gateEntryStatus: GateEntryStatus;
}

export interface FirstWeighmentWeights {
  tareWeight: number | null;
  grossWeight: number | null;
}

export interface SecondWeighmentInsertRow {
  organizationId: string;
  branchId: string;
  gateEntryId: string;
  weighmentNo: string;
  weighbridgeId: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number;
  operator: string | null;
  toleranceExceeded: boolean;
  approvalStatus: 'NOT_REQUIRED' | 'PENDING';
  remarks: string | null;
}

export interface SecondWeighmentRepository {
  findAccessibleGateEntryForUser(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck | null>;
  findFirstWeighmentByGateEntryId(gateEntryId: string): Promise<FirstWeighmentWeights | null>;
  listEligibleGateEntries(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentEligibleListResult>;
  listCompleted(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentCompletedListResult>;
  summaryCounts(userId: string, entryType?: EntryType): Promise<SecondWeighmentSummaryCounts>;
  findExistingByGateEntryId(gateEntryId: string): Promise<SecondWeighment | null>;
  findDetailByIdForUser(id: string, userId: string): Promise<SecondWeighmentDetail | null>;
  insert(input: SecondWeighmentInsertRow, userId: string): Promise<string>;
  update(id: string, input: UpdateSecondWeighmentInput, netWeight: number, userId: string): Promise<void>;
  insertAuditLog(secondWeighmentId: string, action: string, performedBy: string, remarks: string | null): Promise<void>;
  findAuditHistory(secondWeighmentId: string): Promise<SecondWeighmentAuditEntry[]>;
}
