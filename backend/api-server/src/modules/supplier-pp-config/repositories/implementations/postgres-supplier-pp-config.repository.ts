import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  SUPPLIER_PP_CONFIG_LIST_SORTABLE_COLUMNS,
  type ApplicablePpRate,
  type SupplierPpConfig,
  type SupplierPpConfigListItem,
  type SupplierPpConfigListQuery,
  type SupplierPpConfigListResult,
  type SupplierPpConfigStatus,
} from '../../models/supplier-pp-config.model';
import { SupplierPpConfigQueries } from '../../queries/supplier-pp-config.queries';
import type { CreateSupplierPpConfigInput, UpdateSupplierPpConfigInput } from '../../types/supplier-pp-config.types';
import type {
  AccessibleOrganization,
  ReferencedItem,
  ReferencedSupplier,
  SupplierPpConfigRepository,
} from '../interfaces/supplier-pp-config.repository';

interface SupplierPpConfigRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  supplier_id: string;
  item_id: string;
  pp_rate: string;
  effective_from: string;
  config_status: SupplierPpConfigStatus;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SupplierPpConfigListRow {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  supplier_id: string;
  supplier_name: string;
  item_id: string;
  item_name: string;
  pp_rate: string;
  effective_from: string;
  config_status: SupplierPpConfigStatus;
  created_at: Date;
}

function mapRowToConfig(row: SupplierPpConfigRow): SupplierPpConfig {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    supplierId: row.supplier_id,
    itemId: row.item_id,
    ppRate: row.pp_rate,
    effectiveFrom: row.effective_from,
    configStatus: row.config_status,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: SupplierPpConfigListRow): SupplierPpConfigListItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    itemId: row.item_id,
    itemName: row.item_name,
    ppRate: row.pp_rate,
    effectiveFrom: row.effective_from,
    configStatus: row.config_status,
    createdAt: row.created_at,
  };
}

export class PostgresSupplierPpConfigRepository implements SupplierPpConfigRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      SupplierPpConfigQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findSupplierById(supplierId: string): Promise<ReferencedSupplier | null> {
    const result = await this.db.query<{ id: string; organization_id: string; supplier_name: string; supplier_status: 'active' | 'inactive' }>(
      SupplierPpConfigQueries.findSupplierById,
      [supplierId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, supplierName: row.supplier_name, supplierStatus: row.supplier_status };
  }

  async findItemById(itemId: string): Promise<ReferencedItem | null> {
    const result = await this.db.query<{ id: string; organization_id: string; item_name: string; item_status: 'active' | 'inactive' }>(
      SupplierPpConfigQueries.findItemById,
      [itemId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, itemName: row.item_name, itemStatus: row.item_status };
  }

  async list(userId: string, query: SupplierPpConfigListQuery): Promise<SupplierPpConfigListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = SUPPLIER_PP_CONFIG_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [userId, filters.organizationId ?? null, filters.supplierId ?? null, filters.itemId ?? null, filters.configStatus ?? null];

    const [listResult, countResult] = await Promise.all([
      this.db.query<SupplierPpConfigListRow>(SupplierPpConfigQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(SupplierPpConfigQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async create(input: CreateSupplierPpConfigInput, createdBy: string): Promise<SupplierPpConfig> {
    const result = await this.db.query<SupplierPpConfigRow>(SupplierPpConfigQueries.create, [
      input.organizationId,
      input.supplierId,
      input.itemId,
      input.ppRate,
      input.effectiveFrom,
      createdBy,
    ]);
    return mapRowToConfig(result.rows[0]);
  }

  async update(configId: string, input: UpdateSupplierPpConfigInput, updatedBy: string): Promise<SupplierPpConfig> {
    const result = await this.db.query<SupplierPpConfigRow>(SupplierPpConfigQueries.update, [
      configId,
      input.supplierId,
      input.itemId,
      input.ppRate,
      input.effectiveFrom,
      input.configStatus ?? 'active',
      updatedBy,
    ]);
    return mapRowToConfig(result.rows[0]);
  }

  async updateStatus(configId: string, status: SupplierPpConfigStatus, updatedBy: string): Promise<SupplierPpConfig> {
    const result = await this.db.query<SupplierPpConfigRow>(SupplierPpConfigQueries.updateStatus, [configId, status, updatedBy]);
    return mapRowToConfig(result.rows[0]);
  }

  async findById(configId: string): Promise<SupplierPpConfig | null> {
    const result = await this.db.query<SupplierPpConfigRow>(SupplierPpConfigQueries.findById, [configId]);
    return result.rows[0] ? mapRowToConfig(result.rows[0]) : null;
  }

  async findListItemById(configId: string): Promise<SupplierPpConfigListItem | null> {
    const result = await this.db.query<SupplierPpConfigListRow>(SupplierPpConfigQueries.findListItemById, [configId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(configId: string, userId: string): Promise<SupplierPpConfig | null> {
    const result = await this.db.query<SupplierPpConfigRow>(SupplierPpConfigQueries.findByIdForUser, [configId, userId]);
    return result.rows[0] ? mapRowToConfig(result.rows[0]) : null;
  }

  async findApplicableRate(organizationId: string, supplierId: string, itemId: string, asOfDate: string): Promise<ApplicablePpRate | null> {
    const result = await this.db.query<{ pp_rate: string; effective_from: string }>(SupplierPpConfigQueries.findApplicableRate, [
      organizationId,
      supplierId,
      itemId,
      asOfDate,
    ]);
    const row = result.rows[0];
    return row ? { ppRate: row.pp_rate, effectiveFrom: row.effective_from } : null;
  }
}

export const supplierPpConfigRepository: SupplierPpConfigRepository = new PostgresSupplierPpConfigRepository(queryExecutor);
