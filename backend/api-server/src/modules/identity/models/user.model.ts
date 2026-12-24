export type AccountStatus = 'pending_verification' | 'active' | 'inactive' | 'suspended';

export interface User {
  id: string;
  username: string;
  email: string | null;
  mobileNumber: string;
  fullName: string;
  accountStatus: AccountStatus;
  emailVerifiedAt: Date | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  accountStatus: AccountStatus;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  mustChangePassword: boolean;
}

export function toPublicUser(user: User, mustChangePassword: boolean): PublicUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    accountStatus: user.accountStatus,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    mustChangePassword,
  };
}
