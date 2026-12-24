import type { EmployeeEmergencyContact, EmployeeAddress, EmployeeGender, EmployeeStatus } from '../models/employee.model';

export interface CreateEmployeeInput {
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

export interface UpdateEmployeeInput extends CreateEmployeeInput {
  employeeStatus?: EmployeeStatus;
}

/** Full editable detail for pre-filling the Add/Edit Employee form. */
export interface EmployeeEditDetail extends CreateEmployeeInput {
  id: string;
  employeeStatus: EmployeeStatus;
}

/** Fully name-resolved employee detail for read-only viewing. */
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
  createdAt: Date;
  updatedAt: Date;
}
