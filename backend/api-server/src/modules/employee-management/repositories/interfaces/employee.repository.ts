import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  Employee,
  EmployeeAddress,
  EmployeeEmergencyContact,
  EmployeeGender,
  EmployeeListQuery,
  EmployeeListItem,
  EmployeeListResult,
  EmployeeOption,
  EmployeeStatus,
  EmployeeSummaryCounts,
} from '../../models/employee.model';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface BranchScopeCheck {
  id: string;
  organizationId: string;
  branchName: string;
  branchStatus: string;
}

export interface ReportingManagerScopeCheck {
  id: string;
  organizationId: string;
  employeeStatus: EmployeeStatus;
}

export interface EmployeeViewDetailRow {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: EmployeeGender | null;
  mobileNumber: string;
  alternateMobileNumber: string | null;
  personalEmail: string | null;
  departmentId: string;
  departmentName: string;
  designationId: string;
  designationName: string;
  employmentTypeId: string;
  employmentTypeName: string;
  dateOfJoining: string;
  dateOfLeaving: string | null;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  employeeStatus: EmployeeStatus;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEmployeeRow {
  organizationId: string;
  branchId: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  mobileNumber: string;
  alternateMobileNumber?: string | null;
  personalEmail?: string | null;
  departmentId: string;
  designationId: string;
  employmentTypeId: string;
  dateOfJoining: string;
  dateOfLeaving?: string | null;
  reportingManagerId?: string | null;
  remarks?: string | null;
}

export interface UpdateEmployeeRow extends CreateEmployeeRow {
  employeeStatus: EmployeeStatus;
}

export interface EmployeeManagementRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<BranchScopeCheck | null>;
  findReportingManagerById(employeeId: string): Promise<ReportingManagerScopeCheck | null>;
  list(userId: string, query: EmployeeListQuery): Promise<EmployeeListResult>;
  summaryCounts(userId: string): Promise<EmployeeSummaryCounts>;
  listEmployeeOptions(organizationId: string, excludeEmployeeId?: string): Promise<EmployeeOption[]>;
  create(input: CreateEmployeeRow, createdBy: string): Promise<Employee>;
  update(employeeId: string, input: UpdateEmployeeRow, updatedBy: string): Promise<Employee | null>;
  updateStatus(employeeId: string, status: EmployeeStatus, updatedBy: string): Promise<Employee | null>;
  findById(employeeId: string): Promise<Employee | null>;
  findListItemById(employeeId: string): Promise<EmployeeListItem | null>;
  findByIdForUser(employeeId: string, userId: string): Promise<Employee | null>;
  findViewDetailById(employeeId: string): Promise<EmployeeViewDetailRow | null>;
  findAddressByEmployeeId(employeeId: string): Promise<EmployeeAddress | null>;
  findContactByEmployeeId(employeeId: string): Promise<EmployeeEmergencyContact | null>;
  replaceAddress(employeeId: string, address: EmployeeAddress | null | undefined): Promise<void>;
  replaceEmergencyContact(employeeId: string, contact: EmployeeEmergencyContact | null | undefined): Promise<void>;
}
