import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type {
  PermissionModuleGroup,
  RoleListItem,
  RoleListQuery,
  RoleListResult,
  RoleOption,
  RoleStatus,
  RoleSummaryCounts,
} from '../models/role.model';
import { PostgresRoleManagementRepository } from '../repositories/implementations/postgres-role.repository';
import type { RoleManagementRepository } from '../repositories/interfaces/role.repository';
import type { CreateRoleInput, RoleEditDetail, RoleViewDetail, UpdateRoleInput } from '../types/role.types';

const ROLE_CODE_CONFLICT_MESSAGE = 'A role with this code already exists for this organization';

export class RoleManagementService {
  constructor(private readonly roleRepository: RoleManagementRepository) {}

  async listRoles(userId: string, query: RoleListQuery): Promise<RoleListResult> {
    await this.requireAnyViewPermission(userId);
    return this.roleRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<RoleSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.roleRepository.summaryCounts(userId);
  }

  async listRoleOptions(userId: string, organizationId: string): Promise<RoleOption[]> {
    const organization = await this.roleRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    await this.requireAnyViewPermission(userId);
    return this.roleRepository.listOptions(userId, organizationId);
  }

  /** The permission set a user holds in one organization, as `"MODULE:ACTION"` strings - not
   * itself permission-gated, since a user must always be able to ask what they can do. */
  async getMyPermissions(userId: string, organizationId: string): Promise<string[]> {
    const permissions = await authorizationService.getPermissions(userId, organizationId);
    return Array.from(permissions);
  }

  async getPermissionCatalog(userId: string): Promise<PermissionModuleGroup[]> {
    await this.requireAnyViewPermission(userId);
    const items = await this.roleRepository.listPermissionCatalog();
    const groups = new Map<string, PermissionModuleGroup>();

    for (const item of items) {
      const existing = groups.get(item.moduleCode);
      if (existing) {
        existing.actions.push(item);
      } else {
        groups.set(item.moduleCode, { moduleCode: item.moduleCode, moduleName: item.moduleName, actions: [item] });
      }
    }

    return Array.from(groups.values());
  }

  async createRole(userId: string, input: CreateRoleInput): Promise<RoleListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    await this.requireValidPermissionIds(input.permissionIds);

    try {
      const roleId = await withTransaction(async (db) => {
        const txRoleRepository = new PostgresRoleManagementRepository(db);
        const role = await txRoleRepository.create(
          { organizationId: input.organizationId, roleCode: input.roleCode, roleName: input.roleName, description: input.description },
          userId,
        );

        for (const permissionId of input.permissionIds) {
          await txRoleRepository.insertRolePermission(role.id, permissionId);
        }

        return role.id;
      });

      const created = await this.roleRepository.findListItemById(roleId);
      if (!created) {
        throw new Error('Role was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateRole(roleId: string, userId: string, input: UpdateRoleInput): Promise<RoleListItem> {
    const existing = await this.requireEditableRole(roleId, userId);

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    await this.requireValidPermissionIds(input.permissionIds);

    const resolvedStatus: RoleStatus = input.roleStatus ?? existing.roleStatus;

    try {
      await withTransaction(async (db) => {
        const txRoleRepository = new PostgresRoleManagementRepository(db);
        await txRoleRepository.update(
          roleId,
          {
            organizationId: input.organizationId,
            roleCode: input.roleCode,
            roleName: input.roleName,
            description: input.description,
            roleStatus: resolvedStatus,
          },
          userId,
        );
        await txRoleRepository.deleteRolePermissions(roleId);
        for (const permissionId of input.permissionIds) {
          await txRoleRepository.insertRolePermission(roleId, permissionId);
        }
      });
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.roleRepository.findListItemById(roleId);
    if (!updated) {
      throw new Error('Role was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateRoleStatus(roleId: string, userId: string, status: RoleStatus): Promise<RoleListItem> {
    const existing = await this.requireEditableRole(roleId, userId);
    if (existing.organizationId) {
      await this.requirePermission(userId, existing.organizationId, 'STATUS_TOGGLE');
    }

    await this.roleRepository.updateStatus(roleId, status, userId);

    const updated = await this.roleRepository.findListItemById(roleId);
    if (!updated) {
      throw new Error('Role status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getRoleForEdit(roleId: string, userId: string): Promise<RoleEditDetail | null> {
    const role = await this.roleRepository.findByIdForUser(roleId, userId);
    if (!role) return null;
    if (role.organizationId) {
      await this.requirePermission(userId, role.organizationId, 'VIEW');
    } else {
      await this.requireAnyViewPermission(userId);
    }

    const permissionIds = await this.roleRepository.getRolePermissionIds(roleId);

    return {
      id: role.id,
      organizationId: role.organizationId ?? '',
      roleCode: role.roleCode,
      roleName: role.roleName,
      description: role.description ?? undefined,
      permissionIds,
      roleStatus: role.roleStatus,
    };
  }

  async getRoleForView(roleId: string, userId: string): Promise<RoleViewDetail | null> {
    const role = await this.roleRepository.findByIdForUser(roleId, userId);
    if (!role) return null;
    if (role.organizationId) {
      await this.requirePermission(userId, role.organizationId, 'VIEW');
    } else {
      await this.requireAnyViewPermission(userId);
    }

    const organization = role.organizationId
      ? await this.roleRepository.findAccessibleOrganizationForUser(role.organizationId, userId)
      : null;
    const grantedPermissionIds = await this.roleRepository.getRolePermissionIds(roleId);

    return {
      id: role.id,
      organizationId: role.organizationId,
      organizationName: organization?.organizationName ?? null,
      organizationCode: organization?.organizationCode ?? null,
      roleCode: role.roleCode,
      roleName: role.roleName,
      description: role.description,
      isSystem: role.isSystem,
      roleStatus: role.roleStatus,
      grantedPermissionIds,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'ROLE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'ROLE', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireEditableRole(roleId: string, userId: string) {
    const existing = await this.roleRepository.findByIdForUser(roleId, userId);
    if (!existing) {
      throw new NotFoundError('Role not found');
    }
    if (existing.isSystem) {
      throw new ForbiddenError('System roles cannot be modified');
    }
    return existing;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.roleRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new roles' }]);
    }
    return organization;
  }

  private async requireValidPermissionIds(permissionIds: string[]): Promise<void> {
    if (permissionIds.length === 0) return;

    const catalog = await this.roleRepository.listPermissionCatalog();
    const catalogIds = new Set(catalog.map((item) => item.id));
    const invalid = permissionIds.filter((id) => !catalogIds.has(id));
    if (invalid.length > 0) {
      throw new ValidationError([{ field: 'permissionIds', message: 'One or more selected permissions do not exist' }]);
    }
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_roles_org_code' || error.constraint === 'uq_roles_system_code') {
      throw new ConflictError(ROLE_CODE_CONFLICT_MESSAGE, [{ field: 'roleCode', message: ROLE_CODE_CONFLICT_MESSAGE }]);
    }
  }
}
