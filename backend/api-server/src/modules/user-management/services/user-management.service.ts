import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { userAccountService } from '../../identity/services/user-account.service';
import { organizationMembershipService } from '../../organization/services/organization-membership.service';
import type { UserListItem, UserListQuery, UserListResult, UserStatus, UserSummaryCounts } from '../models/user-management.model';
import type { UserManagementRepository } from '../repositories/interfaces/user-management.repository';
import type { CreateUserInput, UpdateUserInput, UserEditDetail, UserViewDetail } from '../types/user-management.types';

export class UserManagementService {
  constructor(private readonly userRepository: UserManagementRepository) {}

  async listUsers(userId: string, query: UserListQuery): Promise<UserListResult> {
    await this.requireAnyViewPermission(userId);
    return this.userRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<UserSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.userRepository.summaryCounts(userId);
  }

  async createUser(userId: string, input: CreateUserInput): Promise<UserListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    await this.requireValidRole(input.roleId, organization.id, 'roleId');
    if (input.employeeId) {
      await this.requireValidEmployee(input.employeeId, organization.id, 'employeeId');
    }

    const createdUserId = await withTransaction(async (db) => {
      const user = await userAccountService.createUserAccount(
        {
          username: input.username,
          fullName: input.fullName,
          email: input.email,
          mobileNumber: input.mobileNumber,
          temporaryPassword: input.temporaryPassword,
        },
        db,
      );

      await organizationMembershipService.addMember(db, user.id, organization.id, organization.tenantId, input.roleId, input.employeeId ?? null);

      return user.id;
    });

    const created = await this.userRepository.findListItemById(createdUserId, organization.id);
    if (!created) {
      throw new Error('User was created but could not be re-read immediately afterwards');
    }
    return created;
  }

  async updateUser(targetUserId: string, userId: string, input: UpdateUserInput): Promise<UserListItem> {
    const existing = await this.requireEditableUser(targetUserId, userId);

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    await this.requireValidRole(input.roleId, organization.id, 'roleId');
    if (input.employeeId) {
      await this.requireValidEmployee(input.employeeId, organization.id, 'employeeId');
    }

    const resolvedStatus: UserStatus = input.userStatus ?? existing.userStatus;

    await withTransaction(async (db) => {
      await userAccountService.updateProfile(targetUserId, { fullName: input.fullName, email: input.email, mobileNumber: input.mobileNumber }, db);
      await organizationMembershipService.updateMemberRole(db, organization.id, targetUserId, input.roleId);
      await organizationMembershipService.updateMemberStatus(db, organization.id, targetUserId, resolvedStatus);
      await organizationMembershipService.updateMemberEmployee(db, organization.id, targetUserId, input.employeeId ?? null);
    });

    const updated = await this.userRepository.findListItemById(targetUserId, organization.id);
    if (!updated) {
      throw new Error('User was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateUserStatus(targetUserId: string, userId: string, status: UserStatus): Promise<UserListItem> {
    const existing = await this.requireEditableUser(targetUserId, userId);
    await this.requirePermission(userId, existing.organizationId, 'STATUS_TOGGLE');

    await withTransaction(async (db) => {
      await organizationMembershipService.updateMemberStatus(db, existing.organizationId, targetUserId, status);
    });

    const updated = await this.userRepository.findListItemById(targetUserId, existing.organizationId);
    if (!updated) {
      throw new Error('User status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getUserForEdit(targetUserId: string, userId: string): Promise<UserEditDetail | null> {
    const detail = await this.userRepository.findDetailByIdForUser(targetUserId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');

    return {
      id: detail.id,
      organizationId: detail.organizationId,
      username: detail.username,
      fullName: detail.fullName,
      email: detail.email,
      mobileNumber: detail.mobileNumber,
      roleId: detail.roleId,
      employeeId: detail.employeeId,
      userStatus: detail.userStatus,
    };
  }

  async getUserForView(targetUserId: string, userId: string): Promise<UserViewDetail | null> {
    const detail = await this.userRepository.findDetailByIdForUser(targetUserId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');

    return detail;
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'USER', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'USER', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireEditableUser(targetUserId: string, userId: string): Promise<UserViewDetail> {
    const existing = await this.userRepository.findDetailByIdForUser(targetUserId, userId);
    if (!existing) {
      throw new NotFoundError('User not found');
    }
    return existing;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.userRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new users' }]);
    }
    return organization;
  }

  private async requireValidRole(roleId: string, organizationId: string, field: string): Promise<void> {
    const role = await this.userRepository.findRoleScopeCheckById(roleId);
    if (!role || (role.organizationId !== null && role.organizationId !== organizationId)) {
      throw new ValidationError([{ field, message: 'Selected role does not belong to the selected organization' }]);
    }
    if (role.roleStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected role is inactive' }]);
    }
  }

  private async requireValidEmployee(employeeId: string, organizationId: string, field: string): Promise<void> {
    const employee = await this.userRepository.findEmployeeScopeCheckById(employeeId);
    if (!employee || employee.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected employee does not belong to the selected organization' }]);
    }
    if (employee.employeeStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected employee is inactive' }]);
    }
  }
}
