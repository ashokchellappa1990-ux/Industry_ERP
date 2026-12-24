import { hashPassword } from '../../../core/authentication/password-hasher';
import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { ConflictError } from '../../../core/exceptions/app-error';
import { USER_UNIQUE_CONSTRAINT_MESSAGES } from '../constants/unique-constraint-messages';
import { PostgresUserCredentialRepository } from '../repositories/implementations/postgres-user-credential.repository';
import { PostgresUserRepository } from '../repositories/implementations/postgres-user.repository';
import type { AuthAuditRepository } from '../repositories/interfaces/auth-audit.repository';
import type { UserRepository } from '../repositories/interfaces/user.repository';
import type { PublicUser } from '../models/user.model';
import { toPublicUser } from '../models/user.model';
import type { RegisterInput } from '../types/auth.types';
import type { LoginContext } from './auth.service';

export class RegistrationService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly authAuditRepository: AuthAuditRepository,
  ) {}

  async checkUsernameAvailability(username: string): Promise<boolean> {
    const exists = await this.userRepository.existsByUsername(username);
    return !exists;
  }

  async register(input: RegisterInput, context: LoginContext): Promise<PublicUser> {
    const passwordHash = await hashPassword(input.password);

    try {
      const user = await withTransaction(async (db) => {
        const txUserRepository = new PostgresUserRepository(db);
        const txCredentialRepository = new PostgresUserCredentialRepository(db);

        const createdUser = await txUserRepository.create({
          username: input.username,
          email: input.email,
          mobileNumber: input.mobileNumber,
          fullName: input.fullName,
          // Email/mobile verification is a future milestone (not yet implemented), so there is
          // no mechanism to later flip a pending account to active. Accounts are activated
          // immediately so registration is genuinely usable end-to-end today.
          accountStatus: 'active',
        });

        await txCredentialRepository.create(createdUser.id, passwordHash);

        return createdUser;
      });

      await this.authAuditRepository.record({
        userId: user.id,
        eventType: 'REGISTER_SUCCESS',
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });

      return toPublicUser(user, false);
    } catch (error) {
      if (isUniqueViolation(error)) {
        const match = error.constraint ? USER_UNIQUE_CONSTRAINT_MESSAGES[error.constraint] : undefined;

        await this.authAuditRepository.record({
          userId: null,
          eventType: 'REGISTER_FAILURE',
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          metadata: { reason: 'duplicate', constraint: error.constraint ?? null },
        });

        throw new ConflictError(
          match?.message ?? 'An account with these details already exists',
          match ? [{ field: match.field, message: match.message }] : undefined,
        );
      }

      throw error;
    }
  }
}
