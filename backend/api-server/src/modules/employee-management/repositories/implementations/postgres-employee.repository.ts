import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  EMPLOYEE_LIST_SORTABLE_COLUMNS,
  type Employee,
  type EmployeeAddress,
  type EmployeeEmergencyContact,
  type EmployeeGender,
  type EmployeeListItem,
  type EmployeeListQuery,
  type EmployeeListResult,
  type EmployeeOption,
  type EmployeeStatus,
  type EmployeeSummaryCounts,
} from '../../models/employee.model';
import { EmployeeQueries } from '../../queries/employee.queries';
import type {
  AccessibleOrganization,
  BranchScopeCheck,
  CreateEmployeeRow,
  EmployeeManagementRepository,
  EmployeeViewDetailRow,
  ReportingManagerScopeCheck,
  UpdateEmployeeRow,
} from '../interfaces/employee.repository';

interface EmployeeRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string;
  employee_code: string;
  full_name: string;
  date_of_birth: string | null;
  gender: EmployeeGender | null;
  mobile_number: string;
  alternate_mobile_number: string | null;
  personal_email: string | null;
  department_id: string;
  designation_id: string;
  employment_type_id: string;
  date_of_joining: string;
  date_of_leaving: string | null;
  reporting_manager_id: string | null;
  employee_status: EmployeeStatus;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface EmployeeListRow {
  id: string;
  employee_code: string;
  full_name: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string;
  branch_name: string;
  department_id: string;
  department_name: string;
  designation_id: string;
  designation_name: string;
  employment_type_id: string;
  employment_type_name: string;
  mobile_number: string;
  date_of_joining: string;
  employee_status: EmployeeStatus;
  created_at: Date;
}

interface EmployeeViewDetailRowDb {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string;
  branch_name: string;
  employee_code: string;
  full_name: string;
  date_of_birth: string | null;
  gender: EmployeeGender | null;
  mobile_number: string;
  alternate_mobile_number: string | null;
  personal_email: string | null;
  department_id: string;
  department_name: string;
  designation_id: string;
  designation_name: string;
  employment_type_id: string;
  employment_type_name: string;
  date_of_joining: string;
  date_of_leaving: string | null;
  reporting_manager_id: string | null;
  reporting_manager_name: string | null;
  employee_status: EmployeeStatus;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AddressRow {
  address_line_1: string;
  address_line_2: string | null;
  country_code: string;
  state_id: string;
  district: string | null;
  city: string;
  postal_code: string | null;
}

interface ContactRow {
  contact_person: string;
  designation: string | null;
  mobile_number: string;
  alternate_mobile_number: string | null;
  email: string | null;
}

function mapRowToEmployee(row: EmployeeRow): Employee {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    mobileNumber: row.mobile_number,
    alternateMobileNumber: row.alternate_mobile_number,
    personalEmail: row.personal_email,
    departmentId: row.department_id,
    designationId: row.designation_id,
    employmentTypeId: row.employment_type_id,
    dateOfJoining: row.date_of_joining,
    dateOfLeaving: row.date_of_leaving,
    reportingManagerId: row.reporting_manager_id,
    employeeStatus: row.employee_status,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: EmployeeListRow): EmployeeListItem {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    designationId: row.designation_id,
    designationName: row.designation_name,
    employmentTypeId: row.employment_type_id,
    employmentTypeName: row.employment_type_name,
    mobileNumber: row.mobile_number,
    dateOfJoining: row.date_of_joining,
    employeeStatus: row.employee_status,
    createdAt: row.created_at,
  };
}

function mapRowToViewDetail(row: EmployeeViewDetailRowDb): EmployeeViewDetailRow {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    mobileNumber: row.mobile_number,
    alternateMobileNumber: row.alternate_mobile_number,
    personalEmail: row.personal_email,
    departmentId: row.department_id,
    departmentName: row.department_name,
    designationId: row.designation_id,
    designationName: row.designation_name,
    employmentTypeId: row.employment_type_id,
    employmentTypeName: row.employment_type_name,
    dateOfJoining: row.date_of_joining,
    dateOfLeaving: row.date_of_leaving,
    reportingManagerId: row.reporting_manager_id,
    reportingManagerName: row.reporting_manager_name,
    employeeStatus: row.employee_status,
    remarks: row.remarks,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresEmployeeManagementRepository implements EmployeeManagementRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      EmployeeQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<BranchScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: string }>(
      EmployeeQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async findReportingManagerById(employeeId: string): Promise<ReportingManagerScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; employee_status: EmployeeStatus }>(
      EmployeeQueries.findEmployeeOrgCheckById,
      [employeeId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, employeeStatus: row.employee_status };
  }

  async list(userId: string, query: EmployeeListQuery): Promise<EmployeeListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = EMPLOYEE_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.departmentId ?? null,
      filters.employeeStatus ?? null,
      filters.dateOfJoiningFrom ?? null,
      filters.dateOfJoiningTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<EmployeeListRow>(EmployeeQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(EmployeeQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<EmployeeSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(EmployeeQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async listEmployeeOptions(organizationId: string, excludeEmployeeId?: string): Promise<EmployeeOption[]> {
    const result = await this.db.query<{ id: string; employee_code: string; full_name: string }>(
      EmployeeQueries.listEmployeeOptions,
      [organizationId, excludeEmployeeId ?? null],
    );
    return result.rows.map((row) => ({ id: row.id, employeeCode: row.employee_code, fullName: row.full_name }));
  }

  async create(input: CreateEmployeeRow, createdBy: string): Promise<Employee> {
    const result = await this.db.query<EmployeeRow>(EmployeeQueries.create, [
      input.organizationId,
      input.branchId,
      input.employeeCode,
      input.fullName,
      input.dateOfBirth ?? null,
      input.gender ?? null,
      input.mobileNumber,
      input.alternateMobileNumber ?? null,
      input.personalEmail ?? null,
      input.departmentId,
      input.designationId,
      input.employmentTypeId,
      input.dateOfJoining,
      input.dateOfLeaving ?? null,
      input.reportingManagerId ?? null,
      input.remarks ?? null,
      createdBy,
    ]);
    return mapRowToEmployee(result.rows[0]);
  }

  async update(employeeId: string, input: UpdateEmployeeRow, updatedBy: string): Promise<Employee | null> {
    const result = await this.db.query<EmployeeRow>(EmployeeQueries.update, [
      employeeId,
      input.branchId,
      input.employeeCode,
      input.fullName,
      input.dateOfBirth ?? null,
      input.gender ?? null,
      input.mobileNumber,
      input.alternateMobileNumber ?? null,
      input.personalEmail ?? null,
      input.departmentId,
      input.designationId,
      input.employmentTypeId,
      input.dateOfJoining,
      input.dateOfLeaving ?? null,
      input.reportingManagerId ?? null,
      input.remarks ?? null,
      input.employeeStatus,
      updatedBy,
    ]);
    return result.rows[0] ? mapRowToEmployee(result.rows[0]) : null;
  }

  async updateStatus(employeeId: string, status: EmployeeStatus, updatedBy: string): Promise<Employee | null> {
    const result = await this.db.query<EmployeeRow>(EmployeeQueries.updateStatus, [employeeId, status, updatedBy]);
    return result.rows[0] ? mapRowToEmployee(result.rows[0]) : null;
  }

  async findById(employeeId: string): Promise<Employee | null> {
    const result = await this.db.query<EmployeeRow>(EmployeeQueries.findById, [employeeId]);
    return result.rows[0] ? mapRowToEmployee(result.rows[0]) : null;
  }

  async findListItemById(employeeId: string): Promise<EmployeeListItem | null> {
    const result = await this.db.query<EmployeeListRow>(EmployeeQueries.findListItemById, [employeeId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(employeeId: string, userId: string): Promise<Employee | null> {
    const result = await this.db.query<EmployeeRow>(EmployeeQueries.findByIdForUser, [employeeId, userId]);
    return result.rows[0] ? mapRowToEmployee(result.rows[0]) : null;
  }

  async findViewDetailById(employeeId: string): Promise<EmployeeViewDetailRow | null> {
    const result = await this.db.query<EmployeeViewDetailRowDb>(EmployeeQueries.findViewDetailById, [employeeId]);
    return result.rows[0] ? mapRowToViewDetail(result.rows[0]) : null;
  }

  async findAddressByEmployeeId(employeeId: string): Promise<EmployeeAddress | null> {
    const result = await this.db.query<AddressRow>(EmployeeQueries.findAddressByEmployeeId, [employeeId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      addressLine1: row.address_line_1,
      addressLine2: row.address_line_2,
      countryCode: row.country_code,
      stateId: row.state_id,
      district: row.district,
      city: row.city,
      postalCode: row.postal_code,
    };
  }

  async findContactByEmployeeId(employeeId: string): Promise<EmployeeEmergencyContact | null> {
    const result = await this.db.query<ContactRow>(EmployeeQueries.findContactByEmployeeId, [employeeId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      contactName: row.contact_person,
      relationship: row.designation,
      mobileNumber: row.mobile_number,
      alternateMobileNumber: row.alternate_mobile_number,
      email: row.email,
    };
  }

  async replaceAddress(employeeId: string, address: EmployeeAddress | null | undefined): Promise<void> {
    await this.db.query(EmployeeQueries.deleteAddressByEmployeeId, [employeeId]);
    if (!address) return;
    await this.db.query(EmployeeQueries.insertAddress, [
      employeeId,
      address.addressLine1,
      address.addressLine2 ?? null,
      address.countryCode,
      address.stateId,
      address.district ?? null,
      address.city,
      address.postalCode ?? null,
    ]);
  }

  async replaceEmergencyContact(employeeId: string, contact: EmployeeEmergencyContact | null | undefined): Promise<void> {
    await this.db.query(EmployeeQueries.deleteContactByEmployeeId, [employeeId]);
    if (!contact) return;
    await this.db.query(EmployeeQueries.insertContact, [
      employeeId,
      contact.contactName,
      contact.relationship ?? null,
      contact.mobileNumber,
      contact.alternateMobileNumber ?? null,
      contact.email ?? null,
    ]);
  }
}

export const employeeManagementRepository: EmployeeManagementRepository = new PostgresEmployeeManagementRepository(queryExecutor);
