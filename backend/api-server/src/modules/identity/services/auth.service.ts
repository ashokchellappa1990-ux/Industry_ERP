import { securityConfig } from '../../../config/security.config';
import { verifyPassword } from '../../../core/authentication/password-hasher';
import { AccountInactiveError, AccountLockedError, InvalidCredentialsError } from '../../../core/exceptions/app-error';
import type { AuthAuditRepository } from '../repositories/interfaces/auth-audit.repository';
import type { UserRepository } from '../repositories/interfaces/user.repository';
import type { PublicUser, User } from '../models/user.model';
import { toPublicUser } from '../models/user.model';
import type { LoginCredentials } from '../types/auth.types';

export interface LoginContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly authAuditRepository: AuthAuditRepository,
  ) {}

  async login(credentials: LoginCredentials, context: LoginContext): Promise<PublicUser> {
    const user = await this.userRepository.findByEmail(credentials.email);

    if (!user) {
      await this.recordFailure(null, context, { reason: 'user_not_found' });
      throw new InvalidCredentialsError();
    }

    this.assertAccountIsUsable(user);

    const passwordMatches = await verifyPassword(user.passwordHash, credentials.password);

    if (!passwordMatches) {
      await this.handleFailedAttempt(user, context);
    }

    await this.userRepository.updateLoginSuccess(user.id, new Date());
    await this.authAuditRepository.record({
      userId: user.id,
      eventType: 'LOGIN_SUCCESS',
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return toPublicUser(user);
  }

  private assertAccountIsUsable(user: User): void {
    if (!user.isActive) {
      throw new AccountInactiveError();
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new AccountLockedError();
    }
  }

  private async handleFailedAttempt(user: User, context: LoginContext): Promise<never> {
    const failedLoginAttempts = user.failedLoginAttempts + 1;
    const isNowLocked = failedLoginAttempts >= securityConfig.accountLockout.threshold;
    const lockedUntil = isNowLocked
      ? new Date(Date.now() + securityConfig.accountLockout.durationMs)
      : null;

    await this.userRepository.updateLoginFailure(user.id, failedLoginAttempts, lockedUntil);
    await this.recordFailure(user.id, context, { failedLoginAttempts, locked: isNowLocked });

    if (isNowLocked) {
      await this.authAuditRepository.record({
        userId: user.id,
        eventType: 'ACCOUNT_LOCKED',
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new AccountLockedError();
    }

    throw new InvalidCredentialsError();
  }

  private async recordFailure(
    userId: string | null,
    context: LoginContext,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.authAuditRepository.record({
      userId,
      eventType: 'LOGIN_FAILURE',
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      metadata,
    });
  }

  async recordLogout(userId: string, context: LoginContext): Promise<void> {
    await this.authAuditRepository.record({
      userId,
      eventType: 'LOGOUT',
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  async getSessionUser(userId: string): Promise<PublicUser | null> {
    const user = await this.userRepository.findById(userId);
    return user ? toPublicUser(user) : null;
  }
}
