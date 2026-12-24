export type EmployeeStatus = 'active' | 'inactive';
export type EmployeeGender = 'male' | 'female' | 'other';

export interface EmployeeAddress {
  addressLine1: string;
  addressLine2?: string | null;
  countryCode: string;
  stateId: string;
  district?: string | null;
  city: string;
  postalCode?: string | null;
}

/** The employee's emergency contact. `relationship` is stored in the shared `contacts` table's
 * `designation` column, repurposed for this owner type only - a UI label difference, not a schema
 * change (see migration 050). */
export interface EmployeeEmergencyContact {
  contactName: string;
  relationship?: string | null;
  mobileNumber: string;
  alternateMobileNumber?: string | null;
  email?: string | null;
}

export interface Employee {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: EmployeeGender | null;
  mobileNumber: string;
  alternateMobileNumber: string | null;
  personalEmail: string | null;
  departmentId: string;
  designationId: string;
  employmentTypeId: string;
  dateOfJoining: string;
  dateOfLeaving: string | null;
  reportingManagerId: string | null;
  employeeStatus: EmployeeStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** An employee row for the employee list page, with lookups resolved for display. */
export interface EmployeeListItem {
  id: string;
  employeeCode: string;
  fullName: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  departmentId: string;
  departmentName: string;
  designationId: string;
  designationName: string;
  employmentTypeId: string;
  employmentTypeName: string;
  mobileNumber: string;
  dateOfJoining: string;
  employeeStatus: EmployeeStatus;
  createdAt: Date;
}

export interface EmployeeListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  departmentId?: string;
  employeeStatus?: EmployeeStatus;
  dateOfJoiningFrom?: string;
  dateOfJoiningTo?: string;
}

export const EMPLOYEE_LIST_SORTABLE_COLUMNS = {
  employeeCode: 'e.employee_code',
  fullName: 'e.full_name',
  branchName: 'b.branch_name',
  departmentName: 'dept.master_name',
  designationName: 'desig.master_name',
  employeeStatus: 'e.employee_status',
  dateOfJoining: 'e.date_of_joining',
  createdAt: 'e.created_at',
} as const;

export type EmployeeListSortColumn = keyof typeof EMPLOYEE_LIST_SORTABLE_COLUMNS;

export interface EmployeeListQuery {
  filters: EmployeeListFilters;
  sortColumn: EmployeeListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface EmployeeListResult {
  items: EmployeeListItem[];
  totalCount: number;
}

export interface EmployeeSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

/** id/label option, for the Reporting Manager picker. */
export interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
}
