import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  WAREHOUSE_LIST_SORTABLE_COLUMNS,
  type Warehouse,
  type WarehouseListItem,
  type WarehouseListQuery,
  type WarehouseListResult,
  type WarehouseStatus,
  type WarehouseSummaryCounts,
} from '../../models/warehouse.model';
import { WarehouseQueries } from '../../queries/warehouse.queries';
import type { CreateWarehouseInput, UpdateWarehouseInput } from '../../types/warehouse.types';
import type { AccessibleBranch, AccessibleOrganization, WarehouseRepository } from '../interfaces/warehouse.repository';

interface WarehouseRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string;
  warehouse_code: string;
  warehouse_name: string;
  warehouse_type_id: string;
  warehouse_description: string | null;
  is_default: boolean;
  storage_location_tracking_enabled: boolean;
  allow_multiple_products: boolean;
  allow_negative_stock: boolean;
  capacity: string | null;
  capacity_uom_id: string | null;
  warehouse_status: WarehouseStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface WarehouseListRow {
  id: string;
  warehouse_code: string;
  warehouse_name: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string;
  branch_name: string;
  branch_code: string;
  warehouse_type_name: string;
  city: string;
  is_default: boolean;
  warehouse_status: WarehouseStatus;
  created_at: Date;
}

function mapRowToWarehouse(row: WarehouseRow): Warehouse {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    warehouseCode: row.warehouse_code,
    warehouseName: row.warehouse_name,
    warehouseTypeId: row.warehouse_type_id,
    warehouseDescription: row.warehouse_description,
    isDefault: row.is_default,
    storageLocationTrackingEnabled: row.storage_location_tracking_enabled,
    allowMultipleProducts: row.allow_multiple_products,
    allowNegativeStock: row.allow_negative_stock,
    capacity: row.capacity !== null ? Number(row.capacity) : null,
    capacityUomId: row.capacity_uom_id,
    warehouseStatus: row.warehouse_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: WarehouseListRow): WarehouseListItem {
  return {
    id: row.id,
    warehouseCode: row.warehouse_code,
    warehouseName: row.warehouse_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    branchCode: row.branch_code,
    warehouseTypeName: row.warehouse_type_name,
    city: row.city,
    isDefault: row.is_default,
    warehouseStatus: row.warehouse_status,
    createdAt: row.created_at,
  };
}

export class PostgresWarehouseRepository implements WarehouseRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      WarehouseQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_code: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      WarehouseQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchCode: row.branch_code, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async clearOtherDefaultWarehouses(branchId: string, excludeWarehouseId?: string): Promise<void> {
    await this.db.query(WarehouseQueries.clearOtherDefaultWarehouses, [branchId, excludeWarehouseId ?? null]);
  }

  async list(userId: string, query: WarehouseListQuery): Promise<WarehouseListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = WAREHOUSE_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.warehouseTypeId ?? null,
      filters.warehouseStatus ?? null,
      filters.isDefault ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<WarehouseListRow>(WarehouseQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(WarehouseQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<WarehouseSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(WarehouseQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateWarehouseInput, createdBy: string): Promise<Warehouse> {
    const result = await this.db.query<WarehouseRow>(WarehouseQueries.create, [
      input.organizationId,
      input.branchId,
      input.warehouseCode,
      input.warehouseName,
      input.warehouseTypeId,
      input.warehouseDescription ?? null,
      input.isDefault,
      input.storageLocationTrackingEnabled,
      input.allowMultipleProducts,
      input.allowNegativeStock,
      input.capacity ?? null,
      input.capacityUomId ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToWarehouse(result.rows[0]);
  }

  async update(warehouseId: string, input: UpdateWarehouseInput, updatedBy: string): Promise<Warehouse> {
    const result = await this.db.query<WarehouseRow>(WarehouseQueries.update, [
      warehouseId,
      input.branchId,
      input.warehouseCode,
      input.warehouseName,
      input.warehouseTypeId,
      input.warehouseDescription ?? null,
      input.isDefault,
      input.storageLocationTrackingEnabled,
      input.allowMultipleProducts,
      input.allowNegativeStock,
      input.capacity ?? null,
      input.capacityUomId ?? null,
      input.warehouseStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToWarehouse(result.rows[0]);
  }

  async updateStatus(warehouseId: string, status: WarehouseStatus, updatedBy: string): Promise<Warehouse> {
    const result = await this.db.query<WarehouseRow>(WarehouseQueries.updateStatus, [warehouseId, status, updatedBy]);
    return mapRowToWarehouse(result.rows[0]);
  }

  async findById(warehouseId: string): Promise<Warehouse | null> {
    const result = await this.db.query<WarehouseRow>(WarehouseQueries.findById, [warehouseId]);
    return result.rows[0] ? mapRowToWarehouse(result.rows[0]) : null;
  }

  async findListItemById(warehouseId: string): Promise<WarehouseListItem | null> {
    const result = await this.db.query<WarehouseListRow>(WarehouseQueries.findListItemById, [warehouseId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(warehouseId: string, userId: string): Promise<Warehouse | null> {
    const result = await this.db.query<WarehouseRow>(WarehouseQueries.findByIdForUser, [warehouseId, userId]);
    return result.rows[0] ? mapRowToWarehouse(result.rows[0]) : null;
  }

  async findActiveByBranchId(branchId: string): Promise<{ id: string; warehouseCode: string; warehouseName: string }[]> {
    const result = await this.db.query<{ id: string; warehouse_code: string; warehouse_name: string }>(WarehouseQueries.findActiveByBranchId, [branchId]);
    return result.rows.map((row) => ({ id: row.id, warehouseCode: row.warehouse_code, warehouseName: row.warehouse_name }));
  }

  async countStorageLocations(warehouseId: string): Promise<number> {
    const result = await this.db.query<{ total: number }>(WarehouseQueries.countStorageLocations, [warehouseId]);
    return result.rows[0]?.total ?? 0;
  }
}

export const warehouseRepository: WarehouseRepository = new PostgresWarehouseRepository(queryExecutor);
