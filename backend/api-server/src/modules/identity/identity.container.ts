import { authAuditRepository } from './repositories/implementations/postgres-auth-audit.repository';
import { userCredentialRepository } from './repositories/implementations/postgres-user-credential.repository';
import { userRepository } from './repositories/implementations/postgres-user.repository';
import { AuthService } from './services/auth.service';
import { RegistrationService } from './services/registration.service';

export const authService = new AuthService(userRepository, userCredentialRepository, authAuditRepository);
export const registrationService = new RegistrationService(userRepository, authAuditRepository);
