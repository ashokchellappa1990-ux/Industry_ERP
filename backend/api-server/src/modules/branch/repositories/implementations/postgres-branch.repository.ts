import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import {
  BRANCH_LIST_SORTABLE_COLUMNS,
  type Branch,
  type BranchListItem,
  type BranchListQuery,
  type BranchListResult,
  type BranchStatus,
  type BranchSummaryCounts,
} from '../../models/branch.model';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import { BranchQueries } from '../../queries/branch.queries';
import type { CreateBranchInput, UpdateBranchInput } from '../../types/branch.types';
import type { AccessibleOrganization, BranchRepository } from '../interfaces/branch.repository';

interface BranchRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_entity_type_id: string;
  entity_nature_id: string | null;
  parent_branch_id: string | null;
  branch_name: string;
  branch_code: string;
  display_name: string | null;
  branch_description: string | null;
  effective_from: string;
  effective_to: string | null;
  is_primary_branch: boolean;
  branch_status: BranchStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface BranchListRow {
  id: string;
  branch_code: string;
  branch_name: string;
  display_name: string | null;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_entity_type_name: string;
  country_name: string;
  state_name: string;
  district: string | null;
  city: string;
  contact_person: string;
  mobile_number: string;
  is_primary_branch: boolean;
  branch_status: BranchStatus;
  created_at: Date;
}

function mapRowToBranch(row: BranchRow): Branch {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchEntityTypeId: row.branch_entity_type_id,
    entityNatureId: row.entity_nature_id,
    parentBranchId: row.parent_branch_id,
    branchName: row.branch_name,
    branchCode: row.branch_code,
    displayName: row.display_name,
    branchDescription: row.branch_description,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    isPrimaryBranch: row.is_primary_branch,
    branchStatus: row.branch_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: BranchListRow): BranchListItem {
  return {
    id: row.id,
    branchCode: row.branch_code,
    branchName: row.branch_name,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchEntityTypeName: row.branch_entity_type_name,
    countryName: row.country_name,
    stateName: row.state_name,
    district: row.district,
    city: row.city,
    contactPerson: row.contact_person,
    mobileNumber: row.mobile_number,
    isPrimaryBranch: row.is_primary_branch,
    branchStatus: row.branch_status,
    createdAt: row.created_at,
  };
}

export class PostgresBranchRepository implements BranchRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      BranchQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async clearOtherPrimaryBranches(organizationId: string, excludeBranchId?: string): Promise<void> {
    await this.db.query(BranchQueries.clearOtherPrimaryBranches, [organizationId, excludeBranchId ?? null]);
  }

  async list(userId: string, query: BranchListQuery): Promise<BranchListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = BRANCH_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchEntityTypeId ?? null,
      filters.countryCode ?? null,
      filters.stateId ?? null,
      filters.district ? `%${filters.district}%` : null,
      filters.branchStatus ?? null,
      filters.isPrimaryBranch ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<BranchListRow>(BranchQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(BranchQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<BranchSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(BranchQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateBranchInput, createdBy: string): Promise<Branch> {
    const result = await this.db.query<BranchRow>(BranchQueries.create, [
      input.organizationId,
      input.branchEntityTypeId,
      input.entityNatureId ?? null,
      input.parentBranchId ?? null,
      input.branchName,
      input.branchCode,
      input.displayName ?? null,
      input.branchDescription ?? null,
      input.effectiveFrom,
      input.effectiveTo ?? null,
      input.isPrimaryBranch,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToBranch(result.rows[0]);
  }

  async update(branchId: string, input: UpdateBranchInput, updatedBy: string): Promise<Branch> {
    const result = await this.db.query<BranchRow>(BranchQueries.update, [
      branchId,
      input.branchEntityTypeId,
      input.entityNatureId ?? null,
      input.parentBranchId ?? null,
      input.branchName,
      input.branchCode,
      input.displayName ?? null,
      input.branchDescription ?? null,
      input.effectiveFrom,
      input.effectiveTo ?? null,
      input.isPrimaryBranch,
      input.branchStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToBranch(result.rows[0]);
  }

  async updateStatus(branchId: string, status: BranchStatus, updatedBy: string): Promise<Branch> {
    const result = await this.db.query<BranchRow>(BranchQueries.updateStatus, [branchId, status, updatedBy]);
    return mapRowToBranch(result.rows[0]);
  }

  async findById(branchId: string): Promise<Branch | null> {
    const result = await this.db.query<BranchRow>(BranchQueries.findById, [branchId]);
    return result.rows[0] ? mapRowToBranch(result.rows[0]) : null;
  }

  async findListItemById(branchId: string): Promise<BranchListItem | null> {
    const result = await this.db.query<BranchListRow>(BranchQueries.findListItemById, [branchId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(branchId: string, userId: string): Promise<Branch | null> {
    const result = await this.db.query<BranchRow>(BranchQueries.findByIdForUser, [branchId, userId]);
    return result.rows[0] ? mapRowToBranch(result.rows[0]) : null;
  }

  async findActiveByOrganizationIdExcludingSelf(
    organizationId: string,
    excludeBranchId?: string,
  ): Promise<{ id: string; branchName: string; branchCode: string }[]> {
    const result = await this.db.query<{ id: string; branch_name: string; branch_code: string }>(
      BranchQueries.findActiveByOrganizationIdExcludingSelf,
      [organizationId, excludeBranchId ?? null],
    );
    return result.rows.map((row) => ({ id: row.id, branchName: row.branch_name, branchCode: row.branch_code }));
  }
}

export const branchRepository: BranchRepository = new PostgresBranchRepository(queryExecutor);
