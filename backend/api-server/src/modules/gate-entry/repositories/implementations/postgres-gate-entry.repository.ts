import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  GATE_ENTRY_LIST_SORTABLE_COLUMNS,
  type DispatchType,
  type EntryType,
  type GateEntryListItem,
  type GateEntryListQuery,
  type GateEntryListResult,
  type GateEntryStatus,
  type GateEntrySummaryCounts,
  type TransportMode,
} from '../../models/gate-entry.model';
import { GateEntryQueries } from '../../queries/gate-entry.queries';
import type { GateEntryAuditEntry, GateEntryEditDetail, GateEntryEditItem, GateEntryViewDetail, GateEntryViewItem } from '../../types/gate-entry.types';
import type {
  AccessibleOrganization,
  GateEntryInsertRow,
  GateEntryRepository,
  GateEntryStatusCheck,
  GateEntryUpdateRow,
  ScopeCheck,
} from '../interfaces/gate-entry.repository';

interface GateEntryListRow {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string;
  branch_name: string;
  entry_type: EntryType;
  gate_entry_no: string;
  entry_date_time: Date;
  vehicle_id: string;
  vehicle_no: string;
  transport_company_id: string | null;
  transport_company_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  gate_entry_status: GateEntryStatus;
  created_at: Date;
  has_first_weighment: boolean;
  has_second_weighment: boolean;
}

function mapListRow(row: GateEntryListRow): GateEntryListItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    entryType: row.entry_type,
    gateEntryNo: row.gate_entry_no,
    entryDateTime: row.entry_date_time,
    vehicleId: row.vehicle_id,
    vehicleNo: row.vehicle_no,
    transportCompanyId: row.transport_company_id,
    transportCompanyName: row.transport_company_name,
    customerId: row.customer_id,
    customerName: row.customer_name,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    gateEntryStatus: row.gate_entry_status,
    createdAt: row.created_at,
    hasFirstWeighment: row.has_first_weighment,
    hasSecondWeighment: row.has_second_weighment,
  };
}

interface GateEntryEditRow {
  id: string;
  organization_id: string;
  branch_id: string;
  entry_type: EntryType;
  gate_entry_no: string;
  entry_date_time: Date;
  security_officer: string | null;
  vehicle_id: string;
  vehicle_type_id: string | null;
  transport_company_id: string | null;
  transport_mode: TransportMode | null;
  trailer_number: string | null;
  container_number: string | null;
  dispatch_type: DispatchType | null;
  customer_id: string | null;
  delivery_address: string | null;
  supplier_id: string | null;
  item_category_id: string | null;
  driver_name: string | null;
  driver_mobile: string | null;
  driver_license_no: string | null;
  helper_name: string | null;
  helper_mobile: string | null;
  vehicle_capacity: string | null;
  expected_load_weight: string | null;
  seal_number: string | null;
  gps_available: boolean;
  purpose: string | null;
  expected_exit_time: Date | null;
  loading_bay: string | null;
  remarks: string | null;
  currency_master_id: string | null;
  gate_entry_status: GateEntryStatus;
}

function toNumberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value);
}

function mapEditRow(row: GateEntryEditRow, items: GateEntryEditItem[]): GateEntryEditDetail {
  return {
    id: row.id,
    organizationId: row.organization_id,
    branchId: row.branch_id,
    entryType: row.entry_type,
    gateEntryNo: row.gate_entry_no,
    entryDateTime: row.entry_date_time,
    securityOfficer: row.security_officer,
    vehicleId: row.vehicle_id,
    vehicleTypeId: row.vehicle_type_id,
    transportCompanyId: row.transport_company_id,
    transportMode: row.transport_mode,
    trailerNumber: row.trailer_number,
    containerNumber: row.container_number,
    dispatchType: row.dispatch_type,
    customerId: row.customer_id,
    deliveryAddress: row.delivery_address,
    supplierId: row.supplier_id,
    itemCategoryId: row.item_category_id,
    driverName: row.driver_name,
    driverMobile: row.driver_mobile,
    driverLicenseNo: row.driver_license_no,
    helperName: row.helper_name,
    helperMobile: row.helper_mobile,
    vehicleCapacity: toNumberOrNull(row.vehicle_capacity),
    expectedLoadWeight: toNumberOrNull(row.expected_load_weight),
    sealNumber: row.seal_number,
    gpsAvailable: row.gps_available,
    purpose: row.purpose,
    expectedExitTime: row.expected_exit_time,
    loadingBay: row.loading_bay,
    remarks: row.remarks,
    currencyMasterId: row.currency_master_id,
    gateEntryStatus: row.gate_entry_status,
    items,
  };
}

interface GateEntryViewRow extends GateEntryEditRow {
  organization_name: string;
  organization_code: string;
  branch_name: string;
  vehicle_no: string;
  vehicle_type_name: string | null;
  transport_company_name: string | null;
  customer_name: string | null;
  supplier_name: string | null;
  item_category_name: string | null;
  currency_code: string | null;
  currency_metadata: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

export class PostgresGateEntryRepository implements GateEntryRepository {
  constructor(private readonly db: DatabaseClient = queryExecutor) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(GateEntryQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  private async findScopeCheck(query: string, id: string, statusColumn: 'branch_status' | 'vehicle_status' | 'customer_status' | 'supplier_status' | 'transport_company_status' | 'item_status'): Promise<ScopeCheck | null> {
    const result = await this.db.query<Record<string, string>>(query, [id]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row['id'], organizationId: row['organization_id'], status: row[statusColumn] };
  }

  findBranchScopeCheckById(branchId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findBranchScopeCheckById, branchId, 'branch_status');
  }

  findVehicleScopeCheckById(vehicleId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findVehicleScopeCheckById, vehicleId, 'vehicle_status');
  }

  findCustomerScopeCheckById(customerId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findCustomerScopeCheckById, customerId, 'customer_status');
  }

  findSupplierScopeCheckById(supplierId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findSupplierScopeCheckById, supplierId, 'supplier_status');
  }

  findTransportCompanyScopeCheckById(transportCompanyId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findTransportCompanyScopeCheckById, transportCompanyId, 'transport_company_status');
  }

  findItemScopeCheckById(itemId: string): Promise<ScopeCheck | null> {
    return this.findScopeCheck(GateEntryQueries.findItemScopeCheckById, itemId, 'item_status');
  }

  async findItemCategoryScopeCheckById(itemCategoryId: string): Promise<ScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; is_active: boolean }>(
      GateEntryQueries.findItemCategoryScopeCheckById,
      [itemCategoryId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, status: row.is_active ? 'active' : 'inactive' };
  }

  async findStatusCheckById(gateEntryId: string): Promise<GateEntryStatusCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; gate_entry_status: GateEntryStatus }>(
      GateEntryQueries.findStatusCheckById,
      [gateEntryId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, gateEntryStatus: row.gate_entry_status };
  }

  async list(userId: string, query: GateEntryListQuery): Promise<GateEntryListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = GATE_ENTRY_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.entryType ?? null,
      filters.gateEntryStatus ?? null,
      filters.entryDateFrom ?? null,
      filters.entryDateTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<GateEntryListRow>(GateEntryQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(GateEntryQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapListRow),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string, entryType?: EntryType): Promise<GateEntrySummaryCounts> {
    const result = await this.db.query<{ total: number; waiting: number; inside_factory: number; loading: number; completed: number; exited: number }>(
      GateEntryQueries.summaryCounts,
      [userId, entryType ?? null],
    );
    const row = result.rows[0];
    return {
      total: row?.total ?? 0,
      waiting: row?.waiting ?? 0,
      insideFactory: row?.inside_factory ?? 0,
      loading: row?.loading ?? 0,
      completed: row?.completed ?? 0,
      exited: row?.exited ?? 0,
    };
  }

  async findListItemById(gateEntryId: string, organizationId: string): Promise<GateEntryListItem | null> {
    const result = await this.db.query<GateEntryListRow>(GateEntryQueries.findListItemById, [gateEntryId, organizationId]);
    return result.rows[0] ? mapListRow(result.rows[0]) : null;
  }

  async findEditDetailByIdForUser(gateEntryId: string, userId: string): Promise<GateEntryEditDetail | null> {
    const result = await this.db.query<GateEntryEditRow>(GateEntryQueries.findEditDetailByIdForUser, [gateEntryId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    const items = await this.findItemsByGateEntryId(gateEntryId);
    return mapEditRow(row, items);
  }

  async findItemsByGateEntryId(gateEntryId: string): Promise<GateEntryEditItem[]> {
    const result = await this.db.query<{ item_id: string; quantity: string | null; uom_id: string | null }>(
      GateEntryQueries.findItemsByGateEntryId,
      [gateEntryId],
    );
    return result.rows.map((row) => ({ itemId: row.item_id, quantity: toNumberOrNull(row.quantity), uomId: row.uom_id }));
  }

  async findViewItemsByGateEntryId(gateEntryId: string): Promise<GateEntryViewItem[]> {
    const result = await this.db.query<{ item_id: string; item_code: string; item_name: string; quantity: string | null; uom_code: string | null }>(
      GateEntryQueries.findViewItemsByGateEntryId,
      [gateEntryId],
    );
    return result.rows.map((row) => ({
      itemId: row.item_id,
      itemCode: row.item_code,
      itemName: row.item_name,
      quantity: toNumberOrNull(row.quantity),
      uomCode: row.uom_code,
    }));
  }

  async findViewDetailByIdForUser(gateEntryId: string, userId: string): Promise<GateEntryViewDetail | null> {
    const result = await this.db.query<GateEntryViewRow>(GateEntryQueries.findViewDetailByIdForUser, [gateEntryId, userId]);
    const row = result.rows[0];
    if (!row) return null;

    const [items, auditHistory] = await Promise.all([this.findViewItemsByGateEntryId(gateEntryId), this.findAuditHistory(gateEntryId)]);
    const symbol = row.currency_metadata?.['symbol'];

    return {
      ...mapEditRow(row, []),
      items,
      organizationName: row.organization_name,
      organizationCode: row.organization_code,
      branchName: row.branch_name,
      vehicleNo: row.vehicle_no,
      vehicleTypeName: row.vehicle_type_name,
      transportCompanyName: row.transport_company_name,
      customerName: row.customer_name,
      supplierName: row.supplier_name,
      itemCategoryName: row.item_category_name,
      currencyCode: row.currency_code,
      currencySymbol: typeof symbol === 'string' ? symbol : null,
      auditHistory,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async findAuditHistory(gateEntryId: string): Promise<GateEntryAuditEntry[]> {
    const result = await this.db.query<{
      id: string;
      action: string;
      previous_status: GateEntryStatus | null;
      new_status: GateEntryStatus | null;
      performed_at: Date;
      remarks: string | null;
      performed_by_name: string | null;
    }>(GateEntryQueries.findAuditHistory, [gateEntryId]);

    return result.rows.map((row) => ({
      id: row.id,
      action: row.action,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      performedByName: row.performed_by_name,
      performedAt: row.performed_at,
      remarks: row.remarks,
    }));
  }

  async insert(input: GateEntryInsertRow, userId: string): Promise<string> {
    const result = await this.db.query<{ id: string }>(GateEntryQueries.insert, [
      input.organizationId,
      input.branchId,
      input.entryType,
      input.gateEntryNo,
      input.entryDateTime,
      input.securityOfficer,
      input.vehicleId,
      input.vehicleTypeId,
      input.transportCompanyId,
      input.transportMode,
      input.trailerNumber,
      input.containerNumber,
      input.dispatchType,
      input.customerId,
      input.deliveryAddress,
      input.supplierId,
      input.itemCategoryId,
      input.driverName,
      input.driverMobile,
      input.driverLicenseNo,
      input.helperName,
      input.helperMobile,
      input.vehicleCapacity,
      input.expectedLoadWeight,
      input.sealNumber,
      input.gpsAvailable,
      input.purpose,
      input.expectedExitTime,
      input.loadingBay,
      input.remarks,
      input.currencyMasterId,
      input.gateEntryStatus,
      input.applicationType,
      userId,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('Gate entry could not be created');
    }
    return id;
  }

  async replaceItems(gateEntryId: string, items: { itemId: string; quantity: number | null; uomId: string | null }[]): Promise<void> {
    await this.db.query(GateEntryQueries.deleteItems, [gateEntryId]);
    let lineOrder = 1;
    for (const item of items) {
      await this.db.query(GateEntryQueries.insertItem, [gateEntryId, item.itemId, item.quantity, item.uomId, lineOrder]);
      lineOrder += 1;
    }
  }

  async insertAuditLog(
    gateEntryId: string,
    action: string,
    previousStatus: string | null,
    newStatus: string | null,
    performedBy: string,
    remarks: string | null,
  ): Promise<void> {
    await this.db.query(GateEntryQueries.insertAuditLog, [gateEntryId, action, previousStatus, newStatus, performedBy, remarks, 'WEB']);
  }

  async update(gateEntryId: string, organizationId: string, input: GateEntryUpdateRow, userId: string): Promise<void> {
    await this.db.query(GateEntryQueries.update, [
      gateEntryId,
      organizationId,
      input.branchId,
      input.securityOfficer,
      input.vehicleId,
      input.vehicleTypeId,
      input.transportCompanyId,
      input.transportMode,
      input.trailerNumber,
      input.containerNumber,
      input.dispatchType,
      input.customerId,
      input.deliveryAddress,
      input.supplierId,
      input.itemCategoryId,
      input.driverName,
      input.driverMobile,
      input.driverLicenseNo,
      input.helperName,
      input.helperMobile,
      input.vehicleCapacity,
      input.expectedLoadWeight,
      input.sealNumber,
      input.gpsAvailable,
      input.purpose,
      input.expectedExitTime,
      input.loadingBay,
      input.remarks,
      input.currencyMasterId,
      userId,
    ]);
  }

  async updateStatus(gateEntryId: string, organizationId: string, status: GateEntryStatus, userId: string): Promise<void> {
    await this.db.query(GateEntryQueries.updateStatus, [gateEntryId, organizationId, status, userId]);
  }
}

export const gateEntryRepository: GateEntryRepository = new PostgresGateEntryRepository();
