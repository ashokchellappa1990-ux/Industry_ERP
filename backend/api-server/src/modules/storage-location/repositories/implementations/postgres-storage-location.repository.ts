import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  STORAGE_LOCATION_LIST_SORTABLE_COLUMNS,
  type StorageLocation,
  type StorageLocationListItem,
  type StorageLocationListQuery,
  type StorageLocationListResult,
  type StorageLocationStatus,
  type StorageLocationSummaryCounts,
  type StorageStructure,
} from '../../models/storage-location.model';
import { StorageLocationQueries } from '../../queries/storage-location.queries';
import type { CreateStorageLocationInput, UpdateStorageLocationInput } from '../../types/storage-location.types';
import type { AccessibleBranch, AccessibleOrganization, AccessibleWarehouse, StorageLocationRepository } from '../interfaces/storage-location.repository';

interface StorageLocationRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string;
  warehouse_id: string | null;
  storage_location_code: string;
  storage_location_name: string;
  storage_location_type_id: string;
  description: string | null;
  parent_storage_location_id: string | null;
  capacity: string | null;
  capacity_uom_id: string | null;
  inventory_tracking_enabled: boolean;
  allow_multiple_products: boolean;
  allow_negative_stock: boolean;
  storage_location_status: StorageLocationStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface StorageLocationListRow {
  id: string;
  storage_location_code: string;
  storage_location_name: string;
  organization_id: string;
  organization_name: string;
  branch_id: string;
  branch_name: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  storage_location_type_name: string;
  capacity: string | null;
  capacity_uom_name: string | null;
  storage_location_status: StorageLocationStatus;
  created_at: Date;
}

function mapRowToStorageLocation(row: StorageLocationRow): StorageLocation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    warehouseId: row.warehouse_id,
    storageLocationCode: row.storage_location_code,
    storageLocationName: row.storage_location_name,
    storageLocationTypeId: row.storage_location_type_id,
    description: row.description,
    parentStorageLocationId: row.parent_storage_location_id,
    capacity: row.capacity !== null ? Number(row.capacity) : null,
    capacityUomId: row.capacity_uom_id,
    inventoryTrackingEnabled: row.inventory_tracking_enabled,
    allowMultipleProducts: row.allow_multiple_products,
    allowNegativeStock: row.allow_negative_stock,
    storageLocationStatus: row.storage_location_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: StorageLocationListRow): StorageLocationListItem {
  const storageStructure: StorageStructure = row.warehouse_id === null ? 'branch' : 'warehouse';
  return {
    id: row.id,
    storageLocationCode: row.storage_location_code,
    storageLocationName: row.storage_location_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    branchId: row.branch_id,
    branchName: row.branch_name,
    storageStructure,
    warehouseId: row.warehouse_id,
    warehouseName: row.warehouse_name,
    storageLocationTypeName: row.storage_location_type_name,
    capacity: row.capacity !== null ? Number(row.capacity) : null,
    capacityUomName: row.capacity_uom_name,
    storageLocationStatus: row.storage_location_status,
    createdAt: row.created_at,
  };
}

export class PostgresStorageLocationRepository implements StorageLocationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      StorageLocationQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_code: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      StorageLocationQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchCode: row.branch_code, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async findWarehouseById(warehouseId: string): Promise<AccessibleWarehouse | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_id: string; warehouse_name: string; warehouse_status: 'active' | 'inactive' }>(
      StorageLocationQueries.findWarehouseById,
      [warehouseId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchId: row.branch_id, warehouseName: row.warehouse_name, warehouseStatus: row.warehouse_status };
  }

  async findParentCandidateById(
    storageLocationId: string,
  ): Promise<{ id: string; branchId: string; warehouseId: string | null; parentStorageLocationId: string | null; storageLocationStatus: 'active' | 'inactive' } | null> {
    const result = await this.db.query<{ id: string; branch_id: string; warehouse_id: string | null; parent_storage_location_id: string | null; storage_location_status: 'active' | 'inactive' }>(
      StorageLocationQueries.findParentCandidateById,
      [storageLocationId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      branchId: row.branch_id,
      warehouseId: row.warehouse_id,
      parentStorageLocationId: row.parent_storage_location_id,
      storageLocationStatus: row.storage_location_status,
    };
  }

  async list(userId: string, query: StorageLocationListQuery): Promise<StorageLocationListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = STORAGE_LOCATION_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.warehouseId ?? null,
      filters.storageLocationTypeId ?? null,
      filters.storageLocationStatus ?? null,
      filters.storageStructure ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<StorageLocationListRow>(StorageLocationQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(StorageLocationQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<StorageLocationSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(StorageLocationQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateStorageLocationInput, createdBy: string): Promise<StorageLocation> {
    const result = await this.db.query<StorageLocationRow>(StorageLocationQueries.create, [
      input.organizationId,
      input.branchId,
      input.warehouseId ?? null,
      input.storageLocationCode,
      input.storageLocationName,
      input.storageLocationTypeId,
      input.description ?? null,
      input.parentStorageLocationId ?? null,
      input.capacity ?? null,
      input.capacityUomId ?? null,
      input.inventoryTrackingEnabled,
      input.allowMultipleProducts,
      input.allowNegativeStock,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToStorageLocation(result.rows[0]);
  }

  async update(storageLocationId: string, input: UpdateStorageLocationInput, updatedBy: string): Promise<StorageLocation> {
    const result = await this.db.query<StorageLocationRow>(StorageLocationQueries.update, [
      storageLocationId,
      input.branchId,
      input.warehouseId ?? null,
      input.storageLocationCode,
      input.storageLocationName,
      input.storageLocationTypeId,
      input.description ?? null,
      input.parentStorageLocationId ?? null,
      input.capacity ?? null,
      input.capacityUomId ?? null,
      input.inventoryTrackingEnabled,
      input.allowMultipleProducts,
      input.allowNegativeStock,
      input.storageLocationStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToStorageLocation(result.rows[0]);
  }

  async updateStatus(storageLocationId: string, status: StorageLocationStatus, updatedBy: string): Promise<StorageLocation> {
    const result = await this.db.query<StorageLocationRow>(StorageLocationQueries.updateStatus, [storageLocationId, status, updatedBy]);
    return mapRowToStorageLocation(result.rows[0]);
  }

  async findById(storageLocationId: string): Promise<StorageLocation | null> {
    const result = await this.db.query<StorageLocationRow>(StorageLocationQueries.findById, [storageLocationId]);
    return result.rows[0] ? mapRowToStorageLocation(result.rows[0]) : null;
  }

  async findListItemById(storageLocationId: string): Promise<StorageLocationListItem | null> {
    const result = await this.db.query<StorageLocationListRow>(StorageLocationQueries.findListItemById, [storageLocationId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(storageLocationId: string, userId: string): Promise<StorageLocation | null> {
    const result = await this.db.query<StorageLocationRow>(StorageLocationQueries.findByIdForUser, [storageLocationId, userId]);
    return result.rows[0] ? mapRowToStorageLocation(result.rows[0]) : null;
  }

  async findActiveByBranchId(branchId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]> {
    const result = await this.db.query<{ id: string; storage_location_code: string; storage_location_name: string }>(StorageLocationQueries.findActiveByBranchId, [branchId]);
    return result.rows.map((row) => ({ id: row.id, storageLocationCode: row.storage_location_code, storageLocationName: row.storage_location_name }));
  }

  async findActiveByWarehouseId(warehouseId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]> {
    const result = await this.db.query<{ id: string; storage_location_code: string; storage_location_name: string }>(StorageLocationQueries.findActiveByWarehouseId, [warehouseId]);
    return result.rows.map((row) => ({ id: row.id, storageLocationCode: row.storage_location_code, storageLocationName: row.storage_location_name }));
  }
}

export const storageLocationRepository: StorageLocationRepository = new PostgresStorageLocationRepository(queryExecutor);
