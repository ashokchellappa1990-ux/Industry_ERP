import { authAuditRepository } from './repositories/implementations/postgres-auth-audit.repository';
import { userRepository } from './repositories/implementations/postgres-user.repository';
import { AuthService } from './services/auth.service';

export const authService = new AuthService(userRepository, authAuditRepository);
