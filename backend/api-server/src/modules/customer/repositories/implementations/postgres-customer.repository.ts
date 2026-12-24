import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  CUSTOMER_LIST_SORTABLE_COLUMNS,
  type Customer,
  type CustomerListItem,
  type CustomerListQuery,
  type CustomerListResult,
  type CustomerStatus,
  type CustomerSummaryCounts,
} from '../../models/customer.model';
import { CustomerQueries } from '../../queries/customer.queries';
import type { CreateCustomerInput, UpdateCustomerInput } from '../../types/customer.types';
import type { AccessibleBranch, AccessibleOrganization, CustomerRepository } from '../interfaces/customer.repository';

interface CustomerRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  customer_type_id: string;
  entity_nature_id: string | null;
  customer_name: string;
  customer_code: string;
  display_name: string | null;
  business_description: string | null;
  website: string | null;
  payment_terms_id: string | null;
  credit_period_days: number | null;
  credit_limit: string | null;
  currency_code: string | null;
  customer_status: CustomerStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface CustomerListRow {
  id: string;
  customer_code: string;
  customer_name: string;
  display_name: string | null;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  customer_type_name: string;
  country_name: string;
  state_name: string;
  district: string | null;
  city: string;
  contact_person: string | null;
  mobile_number: string | null;
  customer_status: CustomerStatus;
  created_at: Date;
}

function mapRowToCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    customerTypeId: row.customer_type_id,
    entityNatureId: row.entity_nature_id,
    customerName: row.customer_name,
    displayName: row.display_name,
    customerCode: row.customer_code,
    businessDescription: row.business_description,
    website: row.website,
    paymentTermsId: row.payment_terms_id,
    creditPeriodDays: row.credit_period_days,
    creditLimit: row.credit_limit,
    currencyCode: row.currency_code,
    customerStatus: row.customer_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: CustomerListRow): CustomerListItem {
  return {
    id: row.id,
    customerCode: row.customer_code,
    customerName: row.customer_name,
    displayName: row.display_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    customerTypeName: row.customer_type_name,
    countryName: row.country_name,
    stateName: row.state_name,
    district: row.district,
    city: row.city,
    contactPerson: row.contact_person,
    mobileNumber: row.mobile_number,
    customerStatus: row.customer_status,
    createdAt: row.created_at,
  };
}

export class PostgresCustomerRepository implements CustomerRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      CustomerQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      CustomerQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async list(userId: string, query: CustomerListQuery): Promise<CustomerListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = CUSTOMER_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.customerTypeId ?? null,
      filters.countryCode ?? null,
      filters.stateId ?? null,
      filters.customerScope ?? null,
      filters.customerStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<CustomerListRow>(CustomerQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(CustomerQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<CustomerSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(CustomerQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateCustomerInput, createdBy: string): Promise<Customer> {
    const result = await this.db.query<CustomerRow>(CustomerQueries.create, [
      input.organizationId,
      input.branchId ?? null,
      input.customerTypeId,
      input.entityNatureId ?? null,
      input.customerName,
      input.customerCode,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.paymentTermsId ?? null,
      input.creditPeriodDays ?? null,
      input.creditLimit ?? null,
      input.currencyCode ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToCustomer(result.rows[0]);
  }

  async update(customerId: string, input: UpdateCustomerInput, updatedBy: string): Promise<Customer> {
    const result = await this.db.query<CustomerRow>(CustomerQueries.update, [
      customerId,
      input.branchId ?? null,
      input.customerTypeId,
      input.entityNatureId ?? null,
      input.customerName,
      input.customerCode,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.paymentTermsId ?? null,
      input.creditPeriodDays ?? null,
      input.creditLimit ?? null,
      input.currencyCode ?? null,
      input.customerStatus ?? 'active',
      input.remarks ?? null,
      updatedBy,
    ]);
    return mapRowToCustomer(result.rows[0]);
  }

  async updateStatus(customerId: string, status: CustomerStatus, updatedBy: string): Promise<Customer> {
    const result = await this.db.query<CustomerRow>(CustomerQueries.updateStatus, [customerId, status, updatedBy]);
    return mapRowToCustomer(result.rows[0]);
  }

  async findById(customerId: string): Promise<Customer | null> {
    const result = await this.db.query<CustomerRow>(CustomerQueries.findById, [customerId]);
    return result.rows[0] ? mapRowToCustomer(result.rows[0]) : null;
  }

  async findListItemById(customerId: string): Promise<CustomerListItem | null> {
    const result = await this.db.query<CustomerListRow>(CustomerQueries.findListItemById, [customerId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(customerId: string, userId: string): Promise<Customer | null> {
    const result = await this.db.query<CustomerRow>(CustomerQueries.findByIdForUser, [customerId, userId]);
    return result.rows[0] ? mapRowToCustomer(result.rows[0]) : null;
  }
}

export const customerRepository: CustomerRepository = new PostgresCustomerRepository(queryExecutor);
