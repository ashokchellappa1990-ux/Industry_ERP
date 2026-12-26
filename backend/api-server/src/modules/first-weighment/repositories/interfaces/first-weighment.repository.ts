import type { EntryType, GateEntryStatus } from '../../../gate-entry/models/gate-entry.model';
import type {
  FirstWeighment,
  FirstWeighmentAuditEntry,
  FirstWeighmentCompletedListResult,
  FirstWeighmentDetail,
  FirstWeighmentEligibleListResult,
  FirstWeighmentListQuery,
  FirstWeighmentSummaryCounts,
} from '../../models/first-weighment.model';
import type { UpdateFirstWeighmentInput } from '../../types/first-weighment.types';

export interface GateEntryScopeCheck {
  id: string;
  organizationId: string;
  branchId: string;
  entryType: EntryType;
  gateEntryStatus: GateEntryStatus;
}

export interface ItemScopeCheck {
  id: string;
  organizationId: string;
  status: string;
}

export interface StorageLocationScopeCheck {
  id: string;
  branchId: string;
  status: string;
}

export interface FirstWeighmentInsertRow {
  organizationId: string;
  branchId: string;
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
}

export interface FirstWeighmentRepository {
  findAccessibleGateEntryForUser(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck | null>;
  findItemScopeCheckById(itemId: string): Promise<ItemScopeCheck | null>;
  findStorageLocationScopeCheckById(storageLocationId: string): Promise<StorageLocationScopeCheck | null>;
  listEligibleGateEntries(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentEligibleListResult>;
  listCompleted(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentCompletedListResult>;
  summaryCounts(userId: string, entryType?: EntryType): Promise<FirstWeighmentSummaryCounts>;
  findExistingByGateEntryId(gateEntryId: string): Promise<FirstWeighment | null>;
  findDetailByIdForUser(id: string, userId: string): Promise<FirstWeighmentDetail | null>;
  insert(input: FirstWeighmentInsertRow, userId: string): Promise<string>;
  update(id: string, input: UpdateFirstWeighmentInput, userId: string): Promise<void>;
  insertAuditLog(firstWeighmentId: string, action: string, performedBy: string, remarks: string | null): Promise<void>;
  findAuditHistory(firstWeighmentId: string): Promise<FirstWeighmentAuditEntry[]>;
}
