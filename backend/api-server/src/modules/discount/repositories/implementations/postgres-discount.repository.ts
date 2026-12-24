import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  DISCOUNT_LIST_SORTABLE_COLUMNS,
  type Discount,
  type DiscountListItem,
  type DiscountListQuery,
  type DiscountListResult,
  type DiscountScope,
  type DiscountStatus,
  type DiscountSummaryCounts,
  type DiscountValueType,
} from '../../models/discount.model';
import { DiscountQueries } from '../../queries/discount.queries';
import type { CreateDiscountInput, UpdateDiscountInput } from '../../types/discount.types';
import type {
  AccessibleBranch,
  AccessibleOrganization,
  DiscountRepository,
  ReferencedCustomer,
  ReferencedItem,
} from '../interfaces/discount.repository';

interface DiscountRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  discount_scope: DiscountScope;
  customer_id: string | null;
  item_id: string | null;
  discount_code: string;
  discount_name: string;
  description: string | null;
  discount_value_type: DiscountValueType;
  discount_value: string;
  currency_code: string | null;
  effective_from: string;
  effective_to: string | null;
  discount_status: DiscountStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface DiscountListRow {
  id: string;
  discount_code: string;
  discount_name: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  discount_scope: DiscountScope;
  customer_id: string | null;
  customer_name: string | null;
  item_id: string | null;
  item_name: string | null;
  discount_value_type: DiscountValueType;
  discount_value: string;
  currency_code: string | null;
  effective_from: string;
  effective_to: string | null;
  discount_status: DiscountStatus;
  created_at: Date;
}

function mapRowToDiscount(row: DiscountRow): Discount {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    discountScope: row.discount_scope,
    customerId: row.customer_id,
    itemId: row.item_id,
    discountCode: row.discount_code,
    discountName: row.discount_name,
    description: row.description,
    discountValueType: row.discount_value_type,
    discountValue: row.discount_value,
    currencyCode: row.currency_code,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    discountStatus: row.discount_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: DiscountListRow): DiscountListItem {
  return {
    id: row.id,
    discountCode: row.discount_code,
    discountName: row.discount_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    discountScope: row.discount_scope,
    customerId: row.customer_id,
    customerName: row.customer_name,
    itemId: row.item_id,
    itemName: row.item_name,
    discountValueType: row.discount_value_type,
    discountValue: row.discount_value,
    currencyCode: row.currency_code,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    discountStatus: row.discount_status,
    createdAt: row.created_at,
  };
}

export class PostgresDiscountRepository implements DiscountRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      DiscountQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      DiscountQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async findCustomerById(customerId: string): Promise<ReferencedCustomer | null> {
    const result = await this.db.query<{ id: string; organization_id: string; customer_name: string; customer_status: 'active' | 'inactive' }>(
      DiscountQueries.findCustomerById,
      [customerId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, customerName: row.customer_name, customerStatus: row.customer_status };
  }

  async findItemById(itemId: string): Promise<ReferencedItem | null> {
    const result = await this.db.query<{ id: string; organization_id: string; item_name: string; item_status: 'active' | 'inactive' }>(
      DiscountQueries.findItemById,
      [itemId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, itemName: row.item_name, itemStatus: row.item_status };
  }

  async list(userId: string, query: DiscountListQuery): Promise<DiscountListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = DISCOUNT_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.discountScope ?? null,
      filters.customerId ?? null,
      filters.itemId ?? null,
      filters.discountStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<DiscountListRow>(DiscountQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(DiscountQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<DiscountSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(DiscountQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateDiscountInput, createdBy: string): Promise<Discount> {
    const result = await this.db.query<DiscountRow>(DiscountQueries.create, [
      input.organizationId,
      input.branchId ?? null,
      input.discountScope,
      input.customerId ?? null,
      input.itemId ?? null,
      input.discountCode,
      input.discountName,
      input.description ?? null,
      input.discountValueType,
      input.discountValue,
      input.currencyCode ?? null,
      input.effectiveFrom,
      input.effectiveTo ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToDiscount(result.rows[0]);
  }

  async update(discountId: string, input: UpdateDiscountInput, updatedBy: string): Promise<Discount> {
    const result = await this.db.query<DiscountRow>(DiscountQueries.update, [
      discountId,
      input.branchId ?? null,
      input.discountScope,
      input.customerId ?? null,
      input.itemId ?? null,
      input.discountCode,
      input.discountName,
      input.description ?? null,
      input.discountValueType,
      input.discountValue,
      input.currencyCode ?? null,
      input.effectiveFrom,
      input.effectiveTo ?? null,
      input.discountStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToDiscount(result.rows[0]);
  }

  async updateStatus(discountId: string, status: DiscountStatus, updatedBy: string): Promise<Discount> {
    const result = await this.db.query<DiscountRow>(DiscountQueries.updateStatus, [discountId, status, updatedBy]);
    return mapRowToDiscount(result.rows[0]);
  }

  async findById(discountId: string): Promise<Discount | null> {
    const result = await this.db.query<DiscountRow>(DiscountQueries.findById, [discountId]);
    return result.rows[0] ? mapRowToDiscount(result.rows[0]) : null;
  }

  async findListItemById(discountId: string): Promise<DiscountListItem | null> {
    const result = await this.db.query<DiscountListRow>(DiscountQueries.findListItemById, [discountId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(discountId: string, userId: string): Promise<Discount | null> {
    const result = await this.db.query<DiscountRow>(DiscountQueries.findByIdForUser, [discountId, userId]);
    return result.rows[0] ? mapRowToDiscount(result.rows[0]) : null;
  }
}

export const discountRepository: DiscountRepository = new PostgresDiscountRepository(queryExecutor);
