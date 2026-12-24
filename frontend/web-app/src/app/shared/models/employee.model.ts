export type EmployeeStatus = 'active' | 'inactive';
export type EmployeeGender = 'male' | 'female' | 'other';

export interface EmployeeAddress {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

/** The employee's emergency contact. `relationship` is the UI label for what the backend stores
 * in the shared contacts table's `designation` column, repurposed for this owner type only. */
export interface EmployeeEmergencyContact {
  contactName: string;
  relationship?: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  email?: string;
}

export interface CreateEmployeeRequest {
  organizationId: string;
  branchId: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth?: string;
  gender?: EmployeeGender;
  mobileNumber: string;
  alternateMobileNumber?: string;
  personalEmail?: string;
  departmentId: string;
  designationId: string;
  employmentTypeId: string;
  dateOfJoining: string;
  dateOfLeaving?: string;
  reportingManagerId?: string;
  remarks?: string;
  address?: EmployeeAddress;
  emergencyContact?: EmployeeEmergencyContact;
}

export interface UpdateEmployeeRequest extends CreateEmployeeRequest {
  employeeStatus?: EmployeeStatus;
}

/** Full editable detail for the employee setup form's edit mode. */
export interface EmployeeEditDetail extends CreateEmployeeRequest {
  id: string;
  employeeStatus: EmployeeStatus;
}

/** Fully name-resolved, read-only employee detail - everything the View page shows. */
export interface EmployeeViewDetail {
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
  address: EmployeeAddress | null;
  emergencyContact: EmployeeEmergencyContact | null;
  createdAt: string;
  updatedAt: string;
}

/** An employee row for the employee list page. */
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
  createdAt: string;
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

export type EmployeeListSortColumn =
  | 'employeeCode'
  | 'fullName'
  | 'branchName'
  | 'departmentName'
  | 'designationName'
  | 'employeeStatus'
  | 'dateOfJoining'
  | 'createdAt';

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
