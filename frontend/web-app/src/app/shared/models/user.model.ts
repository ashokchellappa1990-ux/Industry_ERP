export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
}
