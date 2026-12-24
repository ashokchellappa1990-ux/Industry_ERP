import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  SUPPLIER_LIST_SORTABLE_COLUMNS,
  type Supplier,
  type SupplierListItem,
  type SupplierListQuery,
  type SupplierListResult,
  type SupplierStatus,
  type SupplierSummaryCounts,
} from '../../models/supplier.model';
import { SupplierQueries } from '../../queries/supplier.queries';
import type { CreateSupplierInput, UpdateSupplierInput } from '../../types/supplier.types';
import type { AccessibleBranch, AccessibleOrganization, SupplierRepository } from '../interfaces/supplier.repository';

interface SupplierRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  supplier_type_id: string;
  entity_nature_id: string | null;
  supplier_name: string;
  supplier_code: string;
  display_name: string | null;
  business_description: string | null;
  website: string | null;
  payment_terms_id: string | null;
  credit_period_days: number | null;
  currency_code: string | null;
  supplier_status: SupplierStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SupplierListRow {
  id: string;
  supplier_code: string;
  supplier_name: string;
  display_name: string | null;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  supplier_type_name: string;
  country_name: string;
  state_name: string;
  district: string | null;
  city: string;
  contact_person: string | null;
  mobile_number: string | null;
  supplier_status: SupplierStatus;
  created_at: Date;
}

function mapRowToSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    supplierTypeId: row.supplier_type_id,
    entityNatureId: row.entity_nature_id,
    supplierName: row.supplier_name,
    displayName: row.display_name,
    supplierCode: row.supplier_code,
    businessDescription: row.business_description,
    website: row.website,
    paymentTermsId: row.payment_terms_id,
    creditPeriodDays: row.credit_period_days,
    currencyCode: row.currency_code,
    supplierStatus: row.supplier_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: SupplierListRow): SupplierListItem {
  return {
    id: row.id,
    supplierCode: row.supplier_code,
    supplierName: row.supplier_name,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    supplierTypeName: row.supplier_type_name,
    countryName: row.country_name,
    stateName: row.state_name,
    district: row.district,
    city: row.city,
    contactPerson: row.contact_person,
    mobileNumber: row.mobile_number,
    supplierStatus: row.supplier_status,
    createdAt: row.created_at,
  };
}

export class PostgresSupplierRepository implements SupplierRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      SupplierQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      SupplierQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async list(userId: string, query: SupplierListQuery): Promise<SupplierListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = SUPPLIER_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.supplierTypeId ?? null,
      filters.countryCode ?? null,
      filters.stateId ?? null,
      filters.supplierScope ?? null,
      filters.supplierStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
      filters.excludeTransportLinked ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<SupplierListRow>(SupplierQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(SupplierQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<SupplierSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(SupplierQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateSupplierInput, createdBy: string): Promise<Supplier> {
    const result = await this.db.query<SupplierRow>(SupplierQueries.create, [
      input.organizationId,
      input.branchId ?? null,
      input.supplierTypeId,
      input.entityNatureId ?? null,
      input.supplierName,
      input.supplierCode,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.paymentTermsId ?? null,
      input.creditPeriodDays ?? null,
      input.currencyCode ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToSupplier(result.rows[0]);
  }

  async update(supplierId: string, input: UpdateSupplierInput, updatedBy: string): Promise<Supplier> {
    const result = await this.db.query<SupplierRow>(SupplierQueries.update, [
      supplierId,
      input.branchId ?? null,
      input.supplierTypeId,
      input.entityNatureId ?? null,
      input.supplierName,
      input.supplierCode,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.paymentTermsId ?? null,
      input.creditPeriodDays ?? null,
      input.currencyCode ?? null,
      input.supplierStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToSupplier(result.rows[0]);
  }

  async updateStatus(supplierId: string, status: SupplierStatus, updatedBy: string): Promise<Supplier> {
    const result = await this.db.query<SupplierRow>(SupplierQueries.updateStatus, [supplierId, status, updatedBy]);
    return mapRowToSupplier(result.rows[0]);
  }

  async findById(supplierId: string): Promise<Supplier | null> {
    const result = await this.db.query<SupplierRow>(SupplierQueries.findById, [supplierId]);
    return result.rows[0] ? mapRowToSupplier(result.rows[0]) : null;
  }

  async findListItemById(supplierId: string): Promise<SupplierListItem | null> {
    const result = await this.db.query<SupplierListRow>(SupplierQueries.findListItemById, [supplierId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(supplierId: string, userId: string): Promise<Supplier | null> {
    const result = await this.db.query<SupplierRow>(SupplierQueries.findByIdForUser, [supplierId, userId]);
    return result.rows[0] ? mapRowToSupplier(result.rows[0]) : null;
  }
}

export const supplierRepository: SupplierRepository = new PostgresSupplierRepository(queryExecutor);
