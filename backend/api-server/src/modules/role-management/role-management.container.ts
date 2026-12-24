import { roleManagementRepository } from './repositories/implementations/postgres-role.repository';
import { RoleManagementService } from './services/role-management.service';

export const roleManagementService = new RoleManagementService(roleManagementRepository);
