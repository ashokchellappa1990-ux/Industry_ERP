import { hashPassword } from '../../../core/authentication/password-hasher';
import type { DatabaseClient } from '../../../core/database/connection/database-client.interface';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { ConflictError } from '../../../core/exceptions/app-error';
import { USER_UNIQUE_CONSTRAINT_MESSAGES } from '../constants/unique-constraint-messages';
import type { User } from '../models/user.model';
import { PostgresUserCredentialRepository } from '../repositories/implementations/postgres-user-credential.repository';
import { PostgresUserRepository } from '../repositories/implementations/postgres-user.repository';
import type { CreateUserAccountInput, UpdateUserProfileInput } from '../types/auth.types';

/** Admin-initiated user account management (User Master), distinct from `RegistrationService`
 * (self-service signup, with its own `REGISTER_SUCCESS`/`FAILURE` audit trail) and `AuthService`
 * (login). Every method takes the caller's transaction client directly, since creating a user
 * account is never a standalone operation here - it's always paired with an organization
 * membership + role grant (`organization/services/organization-membership.service.ts`) in one
 * transaction owned by `user-management.service.ts`, per AGENTS.md rule 5: a module calls another
 * module's service, never its repository. */
export class UserAccountService {
  async createUserAccount(input: CreateUserAccountInput, db: DatabaseClient): Promise<User> {
    const userRepository = new PostgresUserRepository(db);
    const credentialRepository = new PostgresUserCredentialRepository(db);

    try {
      const passwordHash = await hashPassword(input.temporaryPassword);

      const user = await userRepository.create({
        username: input.username,
        email: input.email,
        mobileNumber: input.mobileNumber,
        fullName: input.fullName,
        accountStatus: 'active',
      });

      await credentialRepository.create(user.id, passwordHash, true);

      return user;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateProfile(userId: string, input: UpdateUserProfileInput, db: DatabaseClient): Promise<User | null> {
    const userRepository = new PostgresUserRepository(db);

    try {
      return await userRepository.updateProfile(userId, input);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    const match = error.constraint ? USER_UNIQUE_CONSTRAINT_MESSAGES[error.constraint] : undefined;
    if (match) {
      throw new ConflictError(match.message, [{ field: match.field, message: match.message }]);
    }
  }
}

export const userAccountService = new UserAccountService();
