import { userManagementRepository } from './repositories/implementations/postgres-user-management.repository';
import { UserManagementService } from './services/user-management.service';

export const userManagementService = new UserManagementService(userManagementRepository);
