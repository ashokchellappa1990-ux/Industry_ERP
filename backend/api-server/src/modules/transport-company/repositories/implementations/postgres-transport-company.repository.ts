import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  TRANSPORT_COMPANY_LIST_SORTABLE_COLUMNS,
  type TransportCompany,
  type TransportCompanyListItem,
  type TransportCompanyListQuery,
  type TransportCompanyListResult,
  type TransportCompanyStatus,
  type TransportCompanySummaryCounts,
} from '../../models/transport-company.model';
import { TransportCompanyQueries } from '../../queries/transport-company.queries';
import type { CreateTransportCompanyInput, UpdateTransportCompanyInput } from '../../types/transport-company.types';
import type { AccessibleBranch, AccessibleOrganization, TransportCompanyRepository } from '../interfaces/transport-company.repository';

interface TransportCompanyRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  transport_company_code: string;
  transport_company_name: string;
  supplier_id: string;
  transport_company_status: TransportCompanyStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface TransportCompanyListRow {
  id: string;
  transport_company_code: string;
  transport_company_name: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  contact_person: string | null;
  phone: string | null;
  gstin: string | null;
  transport_company_status: TransportCompanyStatus;
  created_at: Date;
}

function mapRowToTransportCompany(row: TransportCompanyRow): TransportCompany {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    transportCompanyCode: row.transport_company_code,
    transportCompanyName: row.transport_company_name,
    supplierId: row.supplier_id,
    transportCompanyStatus: row.transport_company_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: TransportCompanyListRow): TransportCompanyListItem {
  return {
    id: row.id,
    transportCompanyCode: row.transport_company_code,
    transportCompanyName: row.transport_company_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    contactPerson: row.contact_person,
    phone: row.phone,
    gstin: row.gstin,
    transportCompanyStatus: row.transport_company_status,
    createdAt: row.created_at,
  };
}

export class PostgresTransportCompanyRepository implements TransportCompanyRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      TransportCompanyQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      TransportCompanyQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async list(userId: string, query: TransportCompanyListQuery): Promise<TransportCompanyListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = TRANSPORT_COMPANY_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.transportCompanyStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<TransportCompanyListRow>(TransportCompanyQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(TransportCompanyQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<TransportCompanySummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(TransportCompanyQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateTransportCompanyInput, supplierId: string, createdBy: string): Promise<TransportCompany> {
    const result = await this.db.query<TransportCompanyRow>(TransportCompanyQueries.create, [
      input.organizationId,
      input.branchId ?? null,
      input.transportCompanyCode,
      input.transportCompanyName,
      supplierId,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToTransportCompany(result.rows[0]);
  }

  async update(transportCompanyId: string, input: UpdateTransportCompanyInput, updatedBy: string): Promise<TransportCompany> {
    const result = await this.db.query<TransportCompanyRow>(TransportCompanyQueries.update, [
      transportCompanyId,
      input.branchId ?? null,
      input.transportCompanyCode,
      input.transportCompanyName,
      input.transportCompanyStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToTransportCompany(result.rows[0]);
  }

  async updateStatus(transportCompanyId: string, status: TransportCompanyStatus, updatedBy: string): Promise<TransportCompany> {
    const result = await this.db.query<TransportCompanyRow>(TransportCompanyQueries.updateStatus, [transportCompanyId, status, updatedBy]);
    return mapRowToTransportCompany(result.rows[0]);
  }

  async findById(transportCompanyId: string): Promise<TransportCompany | null> {
    const result = await this.db.query<TransportCompanyRow>(TransportCompanyQueries.findById, [transportCompanyId]);
    return result.rows[0] ? mapRowToTransportCompany(result.rows[0]) : null;
  }

  async findListItemById(transportCompanyId: string): Promise<TransportCompanyListItem | null> {
    const result = await this.db.query<TransportCompanyListRow>(TransportCompanyQueries.findListItemById, [transportCompanyId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(transportCompanyId: string, userId: string): Promise<TransportCompany | null> {
    const result = await this.db.query<TransportCompanyRow>(TransportCompanyQueries.findByIdForUser, [transportCompanyId, userId]);
    return result.rows[0] ? mapRowToTransportCompany(result.rows[0]) : null;
  }
}

export const transportCompanyRepository: TransportCompanyRepository = new PostgresTransportCompanyRepository(queryExecutor);
