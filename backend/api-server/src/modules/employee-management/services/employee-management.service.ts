import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type {
  EmployeeListItem,
  EmployeeListQuery,
  EmployeeListResult,
  EmployeeOption,
  EmployeeStatus,
  EmployeeSummaryCounts,
} from '../models/employee.model';
import { PostgresEmployeeManagementRepository } from '../repositories/implementations/postgres-employee.repository';
import type { EmployeeManagementRepository } from '../repositories/interfaces/employee.repository';
import type { CreateEmployeeInput, EmployeeEditDetail, EmployeeViewDetail, UpdateEmployeeInput } from '../types/employee.types';

const EMPLOYEE_CODE_CONFLICT_MESSAGE = 'An employee with this code already exists for this organization';

export class EmployeeManagementService {
  constructor(private readonly employeeRepository: EmployeeManagementRepository) {}

  async listEmployees(userId: string, query: EmployeeListQuery): Promise<EmployeeListResult> {
    await this.requireAnyViewPermission(userId);
    return this.employeeRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<EmployeeSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.employeeRepository.summaryCounts(userId);
  }

  async listEmployeeOptions(organizationId: string, userId: string, excludeEmployeeId?: string): Promise<EmployeeOption[]> {
    await this.requireAccessibleOrganization(organizationId, userId);
    await this.requireAnyViewPermission(userId);
    return this.employeeRepository.listEmployeeOptions(organizationId, excludeEmployeeId);
  }

  async createEmployee(userId: string, input: CreateEmployeeInput): Promise<EmployeeListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    await this.requireValidBranch(input.organizationId, input.branchId, 'branchId');
    await this.requireValidReportingManager(input.organizationId, input.reportingManagerId, 'reportingManagerId');

    try {
      const employeeId = await withTransaction(async (db) => {
        const txEmployeeRepository = new PostgresEmployeeManagementRepository(db);
        const employee = await txEmployeeRepository.create(
          {
            organizationId: input.organizationId,
            branchId: input.branchId,
            employeeCode: input.employeeCode,
            fullName: input.fullName,
            dateOfBirth: input.dateOfBirth,
            gender: input.gender,
            mobileNumber: input.mobileNumber,
            alternateMobileNumber: input.alternateMobileNumber,
            personalEmail: input.personalEmail,
            departmentId: input.departmentId,
            designationId: input.designationId,
            employmentTypeId: input.employmentTypeId,
            dateOfJoining: input.dateOfJoining,
            dateOfLeaving: input.dateOfLeaving,
            reportingManagerId: input.reportingManagerId,
            remarks: input.remarks,
          },
          userId,
        );

        await txEmployeeRepository.replaceAddress(employee.id, input.address);
        await txEmployeeRepository.replaceEmergencyContact(employee.id, input.emergencyContact);

        return employee.id;
      });

      const created = await this.employeeRepository.findListItemById(employeeId);
      if (!created) {
        throw new Error('Employee was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateEmployee(employeeId: string, userId: string, input: UpdateEmployeeInput): Promise<EmployeeListItem> {
    const existing = await this.requireEditableEmployee(employeeId, userId);

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    await this.requireValidBranch(input.organizationId, input.branchId, 'branchId');
    await this.requireValidReportingManager(input.organizationId, input.reportingManagerId, 'reportingManagerId', employeeId);

    const resolvedStatus: EmployeeStatus = input.employeeStatus ?? existing.employeeStatus;

    try {
      await withTransaction(async (db) => {
        const txEmployeeRepository = new PostgresEmployeeManagementRepository(db);
        await txEmployeeRepository.update(
          employeeId,
          {
            organizationId: input.organizationId,
            branchId: input.branchId,
            employeeCode: input.employeeCode,
            fullName: input.fullName,
            dateOfBirth: input.dateOfBirth,
            gender: input.gender,
            mobileNumber: input.mobileNumber,
            alternateMobileNumber: input.alternateMobileNumber,
            personalEmail: input.personalEmail,
            departmentId: input.departmentId,
            designationId: input.designationId,
            employmentTypeId: input.employmentTypeId,
            dateOfJoining: input.dateOfJoining,
            dateOfLeaving: input.dateOfLeaving,
            reportingManagerId: input.reportingManagerId,
            remarks: input.remarks,
            employeeStatus: resolvedStatus,
          },
          userId,
        );
        await txEmployeeRepository.replaceAddress(employeeId, input.address);
        await txEmployeeRepository.replaceEmergencyContact(employeeId, input.emergencyContact);
      });
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.employeeRepository.findListItemById(employeeId);
    if (!updated) {
      throw new Error('Employee was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateEmployeeStatus(employeeId: string, userId: string, status: EmployeeStatus): Promise<EmployeeListItem> {
    const existing = await this.requireEditableEmployee(employeeId, userId);
    await this.requirePermission(userId, existing.organizationId, 'STATUS_TOGGLE');

    await this.employeeRepository.updateStatus(employeeId, status, userId);

    const updated = await this.employeeRepository.findListItemById(employeeId);
    if (!updated) {
      throw new Error('Employee status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getEmployeeForEdit(employeeId: string, userId: string): Promise<EmployeeEditDetail | null> {
    const employee = await this.employeeRepository.findByIdForUser(employeeId, userId);
    if (!employee) return null;
    await this.requirePermission(userId, employee.organizationId, 'VIEW');

    const [address, emergencyContact] = await Promise.all([
      this.employeeRepository.findAddressByEmployeeId(employeeId),
      this.employeeRepository.findContactByEmployeeId(employeeId),
    ]);

    return {
      id: employee.id,
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      dateOfBirth: employee.dateOfBirth ?? undefined,
      gender: employee.gender ?? undefined,
      mobileNumber: employee.mobileNumber,
      alternateMobileNumber: employee.alternateMobileNumber ?? undefined,
      personalEmail: employee.personalEmail ?? undefined,
      departmentId: employee.departmentId,
      designationId: employee.designationId,
      employmentTypeId: employee.employmentTypeId,
      dateOfJoining: employee.dateOfJoining,
      dateOfLeaving: employee.dateOfLeaving ?? undefined,
      reportingManagerId: employee.reportingManagerId ?? undefined,
      remarks: employee.remarks ?? undefined,
      employeeStatus: employee.employeeStatus,
      address: address ?? undefined,
      emergencyContact: emergencyContact ?? undefined,
    };
  }

  async getEmployeeForView(employeeId: string, userId: string): Promise<EmployeeViewDetail | null> {
    const employee = await this.employeeRepository.findByIdForUser(employeeId, userId);
    if (!employee) return null;
    await this.requirePermission(userId, employee.organizationId, 'VIEW');

    const [detail, address, emergencyContact] = await Promise.all([
      this.employeeRepository.findViewDetailById(employeeId),
      this.employeeRepository.findAddressByEmployeeId(employeeId),
      this.employeeRepository.findContactByEmployeeId(employeeId),
    ]);

    if (!detail) return null;

    return {
      id: detail.id,
      organizationId: detail.organizationId,
      organizationName: detail.organizationName,
      organizationCode: detail.organizationCode,
      branchId: detail.branchId,
      branchName: detail.branchName,
      employeeCode: detail.employeeCode,
      fullName: detail.fullName,
      dateOfBirth: detail.dateOfBirth,
      gender: detail.gender,
      mobileNumber: detail.mobileNumber,
      alternateMobileNumber: detail.alternateMobileNumber,
      personalEmail: detail.personalEmail,
      departmentId: detail.departmentId,
      departmentName: detail.departmentName,
      designationId: detail.designationId,
      designationName: detail.designationName,
      employmentTypeId: detail.employmentTypeId,
      employmentTypeName: detail.employmentTypeName,
      dateOfJoining: detail.dateOfJoining,
      dateOfLeaving: detail.dateOfLeaving,
      reportingManagerId: detail.reportingManagerId,
      reportingManagerName: detail.reportingManagerName,
      employeeStatus: detail.employeeStatus,
      remarks: detail.remarks,
      address: address ?? null,
      emergencyContact: emergencyContact ?? null,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'EMPLOYEE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'EMPLOYEE', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireEditableEmployee(employeeId: string, userId: string) {
    const existing = await this.employeeRepository.findByIdForUser(employeeId, userId);
    if (!existing) {
      throw new NotFoundError('Employee not found');
    }
    return existing;
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.employeeRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new employees' }]);
    }
    return organization;
  }

  private async requireValidBranch(organizationId: string, branchId: string, field: string): Promise<void> {
    const branch = await this.employeeRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
  }

  private async requireValidReportingManager(
    organizationId: string,
    reportingManagerId: string | undefined,
    field: string,
    selfEmployeeId?: string,
  ): Promise<void> {
    if (!reportingManagerId) return;
    if (reportingManagerId === selfEmployeeId) {
      throw new ValidationError([{ field, message: 'An employee cannot be their own reporting manager' }]);
    }
    const manager = await this.employeeRepository.findReportingManagerById(reportingManagerId);
    if (!manager || manager.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected reporting manager does not belong to the selected organization' }]);
    }
    if (manager.employeeStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected reporting manager is inactive' }]);
    }
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_employees_org_code') {
      throw new ConflictError(EMPLOYEE_CODE_CONFLICT_MESSAGE, [{ field: 'employeeCode', message: EMPLOYEE_CODE_CONFLICT_MESSAGE }]);
    }
  }
}
