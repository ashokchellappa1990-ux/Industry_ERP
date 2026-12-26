import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { EntryType, GateEntryStatus } from '../../../gate-entry/models/gate-entry.model';
import type {
  FirstWeighment,
  FirstWeighmentAuditEntry,
  FirstWeighmentCompletedListItem,
  FirstWeighmentCompletedListResult,
  FirstWeighmentDetail,
  FirstWeighmentEligibleGateEntry,
  FirstWeighmentEligibleListResult,
  FirstWeighmentListQuery,
  FirstWeighmentSummaryCounts,
} from '../../models/first-weighment.model';
import { FirstWeighmentQueries } from '../../queries/first-weighment.queries';
import type { UpdateFirstWeighmentInput } from '../../types/first-weighment.types';
import type {
  FirstWeighmentInsertRow,
  FirstWeighmentRepository,
  GateEntryScopeCheck,
  ItemScopeCheck,
  StorageLocationScopeCheck,
} from '../interfaces/first-weighment.repository';

interface EligibleGateEntryRow {
  id: string;
  gate_entry_no: string;
  entry_type: EntryType;
  entry_date_time: Date;
  vehicle_no: string;
  branch_id: string;
  customer_name: string | null;
  supplier_name: string | null;
  transport_company_name: string | null;
  gate_entry_status: GateEntryStatus;
}

function mapEligibleRow(row: EligibleGateEntryRow): FirstWeighmentEligibleGateEntry {
  return {
    id: row.id,
    gateEntryNo: row.gate_entry_no,
    entryType: row.entry_type,
    entryDateTime: row.entry_date_time,
    vehicleNo: row.vehicle_no,
    branchId: row.branch_id,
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
  operator: string | null;
  created_at: Date;
}

function mapCompletedRow(row: CompletedRow): FirstWeighmentCompletedListItem {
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
    operator: row.operator,
    createdAt: row.created_at,
  };
}

interface FirstWeighmentRow {
  id: string;
  gate_entry_id: string;
  weighment_no: string;
  weighbridge_id: string | null;
  tare_weight: string | null;
  gross_weight: string | null;
  operator: string | null;
  supplier_slip_net_weight: string | null;
  weight_slip_ref_number: string | null;
  inventory_movement_storage_location_id: string | null;
  item_id: string | null;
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
  operator: string | null;
  supplier_slip_net_weight: string | null;
  weight_slip_ref_number: string | null;
  inventory_movement_storage_location_id: string | null;
  storage_location_name: string | null;
  item_id: string | null;
  item_name: string | null;
  remarks: string | null;
  created_at: Date;
}

function mapDetailRow(row: DetailRow, auditHistory: FirstWeighmentAuditEntry[]): FirstWeighmentDetail {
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
    operator: row.operator,
    supplierSlipNetWeight: toNumberOrNull(row.supplier_slip_net_weight),
    weightSlipRefNumber: row.weight_slip_ref_number,
    inventoryMovementStorageLocationId: row.inventory_movement_storage_location_id,
    storageLocationName: row.storage_location_name,
    itemId: row.item_id,
    itemName: row.item_name,
    remarks: row.remarks,
    auditHistory,
    createdAt: row.created_at,
  };
}

function mapFirstWeighmentRow(row: FirstWeighmentRow): FirstWeighment {
  return {
    id: row.id,
    gateEntryId: row.gate_entry_id,
    weighmentNo: row.weighment_no,
    weighbridgeId: row.weighbridge_id,
    tareWeight: toNumberOrNull(row.tare_weight),
    grossWeight: toNumberOrNull(row.gross_weight),
    operator: row.operator,
    supplierSlipNetWeight: toNumberOrNull(row.supplier_slip_net_weight),
    weightSlipRefNumber: row.weight_slip_ref_number,
    inventoryMovementStorageLocationId: row.inventory_movement_storage_location_id,
    itemId: row.item_id,
    remarks: row.remarks,
    createdAt: row.created_at,
  };
}

export class PostgresFirstWeighmentRepository implements FirstWeighmentRepository {
  constructor(private readonly db: DatabaseClient = queryExecutor) {}

  async findAccessibleGateEntryForUser(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_id: string; entry_type: EntryType; gate_entry_status: GateEntryStatus }>(
      FirstWeighmentQueries.findAccessibleGateEntryForUser,
      [gateEntryId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchId: row.branch_id, entryType: row.entry_type, gateEntryStatus: row.gate_entry_status };
  }

  async findItemScopeCheckById(itemId: string): Promise<ItemScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; item_status: string }>(FirstWeighmentQueries.findItemScopeCheckById, [itemId]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, status: row.item_status };
  }

  async findStorageLocationScopeCheckById(storageLocationId: string): Promise<StorageLocationScopeCheck | null> {
    const result = await this.db.query<{ id: string; branch_id: string; storage_location_status: string }>(
      FirstWeighmentQueries.findStorageLocationScopeCheckById,
      [storageLocationId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, branchId: row.branch_id, status: row.storage_location_status };
  }

  async listEligibleGateEntries(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentEligibleListResult> {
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
      this.db.query<EligibleGateEntryRow>(FirstWeighmentQueries.listEligible, [...params, pageSize, offset]),
      this.db.query<{ total: number }>(FirstWeighmentQueries.countEligible, params),
    ]);

    return { items: listResult.rows.map(mapEligibleRow), totalCount: countResult.rows[0]?.total ?? 0 };
  }

  async listCompleted(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentCompletedListResult> {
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
      this.db.query<CompletedRow>(FirstWeighmentQueries.listCompleted, [...params, pageSize, offset]),
      this.db.query<{ total: number }>(FirstWeighmentQueries.countCompleted, params),
    ]);

    return { items: listResult.rows.map(mapCompletedRow), totalCount: countResult.rows[0]?.total ?? 0 };
  }

  async summaryCounts(userId: string, entryType?: EntryType): Promise<FirstWeighmentSummaryCounts> {
    const [todayResult, pendingResult] = await Promise.all([
      this.db.query<{ today_count: number; today_weight_sum: string; completed_count: number }>(FirstWeighmentQueries.summaryToday, [
        userId,
        entryType ?? null,
      ]),
      this.db.query<{ total: number }>(FirstWeighmentQueries.summaryPending, [userId, entryType ?? null]),
    ]);
    const todayRow = todayResult.rows[0];

    return {
      todayCount: todayRow?.today_count ?? 0,
      todayWeightSum: todayRow ? Number(todayRow.today_weight_sum) : 0,
      pendingCount: pendingResult.rows[0]?.total ?? 0,
      completedCount: todayRow?.completed_count ?? 0,
    };
  }

  async findExistingByGateEntryId(gateEntryId: string): Promise<FirstWeighment | null> {
    const result = await this.db.query<FirstWeighmentRow>(FirstWeighmentQueries.findExistingByGateEntryId, [gateEntryId]);
    return result.rows[0] ? mapFirstWeighmentRow(result.rows[0]) : null;
  }

  async findDetailByIdForUser(id: string, userId: string): Promise<FirstWeighmentDetail | null> {
    const result = await this.db.query<DetailRow>(FirstWeighmentQueries.findDetailByIdForUser, [id, userId]);
    const row = result.rows[0];
    if (!row) return null;
    const auditHistory = await this.findAuditHistory(row.id);
    return mapDetailRow(row, auditHistory);
  }

  async findAuditHistory(firstWeighmentId: string): Promise<FirstWeighmentAuditEntry[]> {
    const result = await this.db.query<{
      id: string;
      action: string;
      performed_at: Date;
      remarks: string | null;
      performed_by_name: string | null;
    }>(FirstWeighmentQueries.findAuditHistory, [firstWeighmentId]);

    return result.rows.map((row) => ({
      id: row.id,
      action: row.action,
      performedByName: row.performed_by_name,
      performedAt: row.performed_at,
      remarks: row.remarks,
    }));
  }

  async insert(input: FirstWeighmentInsertRow, userId: string): Promise<string> {
    const result = await this.db.query<{ id: string }>(FirstWeighmentQueries.insert, [
      input.organizationId,
      input.branchId,
      input.gateEntryId,
      input.weighmentNo,
      input.weighbridgeId,
      input.tareWeight,
      input.grossWeight,
      input.operator,
      input.supplierSlipNetWeight,
      input.weightSlipRefNumber,
      input.inventoryMovementStorageLocationId,
      input.itemId,
      input.remarks,
      userId,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('First weighment could not be created');
    }
    return id;
  }

  async update(id: string, input: UpdateFirstWeighmentInput, userId: string): Promise<void> {
    await this.db.query(FirstWeighmentQueries.update, [
      id,
      input.weighbridgeId ?? null,
      input.tareWeight ?? null,
      input.grossWeight ?? null,
      input.operator ?? null,
      input.supplierSlipNetWeight ?? null,
      input.weightSlipRefNumber ?? null,
      input.inventoryMovementStorageLocationId ?? null,
      input.itemId ?? null,
      input.remarks ?? null,
      userId,
    ]);
  }

  async insertAuditLog(firstWeighmentId: string, action: string, performedBy: string, remarks: string | null): Promise<void> {
    await this.db.query(FirstWeighmentQueries.insertAuditLog, [firstWeighmentId, action, performedBy, remarks]);
  }
}

export const firstWeighmentRepository: FirstWeighmentRepository = new PostgresFirstWeighmentRepository();
