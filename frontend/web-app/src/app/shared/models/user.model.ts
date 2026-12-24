export type AccountStatus = 'pending_verification' | 'active' | 'inactive' | 'suspended';

export interface PublicUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  accountStatus: AccountStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
}
