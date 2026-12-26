import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { EntryType, GateEntryStatus } from '../../../gate-entry/models/gate-entry.model';
import type {
  ApprovalStatus,
  SecondWeighment,
  SecondWeighmentAuditEntry,
  SecondWeighmentCompletedListItem,
  SecondWeighmentCompletedListResult,
  SecondWeighmentDetail,
  SecondWeighmentEligibleGateEntry,
  SecondWeighmentEligibleListResult,
  SecondWeighmentListQuery,
  SecondWeighmentSummaryCounts,
} from '../../models/second-weighment.model';
import { SecondWeighmentQueries } from '../../queries/second-weighment.queries';
import type { UpdateSecondWeighmentInput } from '../../types/second-weighment.types';
import type {
  FirstWeighmentWeights,
  GateEntryScopeCheck,
  SecondWeighmentInsertRow,
  SecondWeighmentRepository,
} from '../interfaces/second-weighment.repository';

interface EligibleGateEntryRow {
  id: string;
  gate_entry_no: string;
  entry_type: EntryType;
  entry_date_time: Date;
  vehicle_no: string;
  customer_name: string | null;
  supplier_name: string | null;
  transport_company_name: string | null;
  gate_entry_status: GateEntryStatus;
}

function mapEligibleRow(row: EligibleGateEntryRow): SecondWeighmentEligibleGateEntry {
  return {
    id: row.id,
    gateEntryNo: row.gate_entry_no,
    entryType: row.entry_type,
    entryDateTime: row.entry_date_time,
    vehicleNo: row.vehicle_no,
    customerName: row.customer_name,
    supplierName: row.supplier_name,
    transportCompanyName: row.transport_company_name,
    gateEntryStatus: row.gate_entry_status,
  };
}

interface CompletedRow {
  id: string;
  gate_entry_id: string;
  gate_entry_no: string;
  entry_type: EntryType;
  entry_date_time: Date;
  vehicle_no: string;
  customer_name: string | null;
  supplier_name: string | null;
  transport_company_name: string | null;
  gate_entry_status: GateEntryStatus;
  weighment_no: string;
  tare_weight: string | null;
  gross_weight: string | null;
  net_weight: string;
  operator: string | null;
  created_at: Date;
}

function mapCompletedRow(row: CompletedRow): SecondWeighmentCompletedListItem {
  return {
    id: row.id,
    gateEntryId: row.gate_entry_id,
    gateEntryNo: row.gate_entry_no,
    entryType: row.entry_type,
    entryDateTime: row.entry_date_time,
    vehicleNo: row.vehicle_no,
    customerName: row.customer_name,
    supplierName: row.supplier_name,
    transportCompanyName: row.transport_company_name,
    gateEntryStatus: row.gate_entry_status,
    weighmentNo: row.weighment_no,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    netWeight: Number(row.net_weight),
    operator: row.operator,
    createdAt: row.created_at,
  };
}

interface SecondWeighmentRow {
  id: string;
  gate_entry_id: string;
  weighment_no: string;
  weighbridge_id: string | null;
  tare_weight: string | null;
  gross_weight: string | null;
  net_weight: string;
  operator: string | null;
  tolerance_exceeded: boolean;
  approval_status: ApprovalStatus;
  remarks: string | null;
  created_at: Date;
}

function toNumberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

interface DetailRow {
  id: string;
  gate_entry_id: string;
  gate_entry_no: string;
  entry_type: EntryType;
  entry_date_time: Date;
  organization_id: string;
  branch_id: string;
  vehicle_no: string;
  customer_name: string | null;
  supplier_name: string | null;
  transport_company_name: string | null;
  gate_entry_status: GateEntryStatus;
  organization_name: string;
  weighment_no: string;
  weighbridge_id: string | null;
  weighbridge_name: string | null;
  tare_weight: string | null;
  gross_weight: string | null;
  net_weight: string;
  operator: string | null;
  tolerance_exceeded: boolean;
  approval_status: ApprovalStatus;
  remarks: string | null;
  created_at: Date;
}

function mapDetailRow(row: DetailRow, auditHistory: SecondWeighmentAuditEntry[]): SecondWeighmentDetail {
  return {
    id: row.id,
    gateEntryId: row.gate_entry_id,
    gateEntryNo: row.gate_entry_no,
    entryType: row.entry_type,
    entryDateTime: row.entry_date_time,
    organizationId: row.organization_id,
    branchId: row.branch_id,
    vehicleNo: row.vehicle_no,
    customerName: row.customer_name,
    supplierName: row.supplier_name,
    transportCompanyName: row.transport_company_name,
    gateEntryStatus: row.gate_entry_status,
    organizationName: row.organization_name,
    weighmentNo: row.weighment_no,
    weighbridgeId: row.weighbridge_id,
    weighbridgeName: row.weighbridge_name,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    netWeight: Number(row.net_weight),
    operator: row.operator,
    toleranceExceeded: row.tolerance_exceeded,
    approvalStatus: row.approval_status,
    remarks: row.remarks,
    auditHistory,
    createdAt: row.created_at,
  };
}

function mapSecondWeighmentRow(row: SecondWeighmentRow): SecondWeighment {
  return {
    id: row.id,
    gateEntryId: row.gate_entry_id,
    weighmentNo: row.weighment_no,
    weighbridgeId: row.weighbridge_id,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    netWeight: Number(row.net_weight),
    operator: row.operator,
    toleranceExceeded: row.tolerance_exceeded,
    approvalStatus: row.approval_status,
    remarks: row.remarks,
    createdAt: row.created_at,
  };
}

export class PostgresSecondWeighmentRepository implements SecondWeighmentRepository {
  constructor(private readonly db: DatabaseClient = queryExecutor) {}

  async findAccessibleGateEntryForUser(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_id: string; entry_type: EntryType; gate_entry_status: GateEntryStatus }>(
      SecondWeighmentQueries.findAccessibleGateEntryForUser,
      [gateEntryId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchId: row.branch_id, entryType: row.entry_type, gateEntryStatus: row.gate_entry_status };
  }

  async findFirstWeighmentByGateEntryId(gateEntryId: string): Promise<FirstWeighmentWeights | null> {
    const result = await this.db.query<{ tare_weight: string | null; gross_weight: string | null }>(
      SecondWeighmentQueries.findFirstWeighmentByGateEntryId,
      [gateEntryId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { tareWeight: toNumberOrNull(row.tare_weight), grossWeight: toNumberOrNull(row.gross_weight) };
  }

  async listEligibleGateEntries(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentEligibleListResult> {
    const { filters, page, pageSize } = query;
    const params = [
      userId,
      filters.entryType ?? null,
      filters.search ? `%${filters.search}%` : null,
      filters.arrivalFrom ?? null,
      filters.arrivalTo ?? null,
    ];
    const offset = (page - 1) * pageSize;

    const [listResult, countResult] = await Promise.all([
      this.db.query<EligibleGateEntryRow>(SecondWeighmentQueries.listEligible, [...params, pageSize, offset]),
      this.db.query<{ total: number }>(SecondWeighmentQueries.countEligible, params),
    ]);

    return { items: listResult.rows.map(mapEligibleRow), totalCount: countResult.rows[0]?.total ?? 0 };
  }

  async listCompleted(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentCompletedListResult> {
    const { filters, page, pageSize } = query;
    const params = [
      userId,
      filters.entryType ?? null,
      filters.search ? `%${filters.search}%` : null,
      filters.arrivalFrom ?? null,
      filters.arrivalTo ?? null,
    ];
    const offset = (page - 1) * pageSize;

    const [listResult, countResult] = await Promise.all([
      this.db.query<CompletedRow>(SecondWeighmentQueries.listCompleted, [...params, pageSize, offset]),
      this.db.query<{ total: number }>(SecondWeighmentQueries.countCompleted, params),
    ]);

    return { items: listResult.rows.map(mapCompletedRow), totalCount: countResult.rows[0]?.total ?? 0 };
  }

  async summaryCounts(userId: string, entryType?: EntryType): Promise<SecondWeighmentSummaryCounts> {
    const [todayResult, pendingResult] = await Promise.all([
      this.db.query<{ today_count: number; today_net_weight_sum: string; completed_count: number }>(SecondWeighmentQueries.summaryToday, [
        userId,
        entryType ?? null,
      ]),
      this.db.query<{ total: number }>(SecondWeighmentQueries.summaryPending, [userId, entryType ?? null]),
    ]);
    const todayRow = todayResult.rows[0];

    return {
      todayCount: todayRow?.today_count ?? 0,
      todayNetWeightSum: todayRow ? Number(todayRow.today_net_weight_sum) : 0,
      pendingCount: pendingResult.rows[0]?.total ?? 0,
      completedCount: todayRow?.completed_count ?? 0,
    };
  }

  async findExistingByGateEntryId(gateEntryId: string): Promise<SecondWeighment | null> {
    const result = await this.db.query<SecondWeighmentRow>(SecondWeighmentQueries.findExistingByGateEntryId, [gateEntryId]);
    return result.rows[0] ? mapSecondWeighmentRow(result.rows[0]) : null;
  }

  async findDetailByIdForUser(id: string, userId: string): Promise<SecondWeighmentDetail | null> {
    const result = await this.db.query<DetailRow>(SecondWeighmentQueries.findDetailByIdForUser, [id, userId]);
    const row = result.rows[0];
    if (!row) return null;
    const auditHistory = await this.findAuditHistory(row.id);
    return mapDetailRow(row, auditHistory);
  }

  async findAuditHistory(secondWeighmentId: string): Promise<SecondWeighmentAuditEntry[]> {
    const result = await this.db.query<{
      id: string;
      action: string;
      performed_at: Date;
      remarks: string | null;
      performed_by_name: string | null;
    }>(SecondWeighmentQueries.findAuditHistory, [secondWeighmentId]);

    return result.rows.map((row) => ({
      id: row.id,
      action: row.action,
      performedByName: row.performed_by_name,
      performedAt: row.performed_at,
      remarks: row.remarks,
    }));
  }

  async insert(input: SecondWeighmentInsertRow, userId: string): Promise<string> {
    const result = await this.db.query<{ id: string }>(SecondWeighmentQueries.insert, [
      input.organizationId,
      input.branchId,
      input.gateEntryId,
      input.weighmentNo,
      input.weighbridgeId,
      input.tareWeight,
      input.grossWeight,
      input.netWeight,
      input.operator,
      input.toleranceExceeded,
      input.approvalStatus,
      input.remarks,
      userId,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('Second weighment could not be created');
    }
    return id;
  }

  async update(id: string, input: UpdateSecondWeighmentInput, netWeight: number, userId: string): Promise<void> {
    await this.db.query(SecondWeighmentQueries.update, [
      id,
      input.weighbridgeId ?? null,
      input.tareWeight ?? null,
      input.grossWeight ?? null,
      netWeight,
      input.operator ?? null,
      input.remarks ?? null,
      userId,
    ]);
  }

  async insertAuditLog(secondWeighmentId: string, action: string, performedBy: string, remarks: string | null): Promise<void> {
    await this.db.query(SecondWeighmentQueries.insertAuditLog, [secondWeighmentId, action, performedBy, remarks]);
  }
}

export const secondWeighmentRepository: SecondWeighmentRepository = new PostgresSecondWeighmentRepository();
