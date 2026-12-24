import type { UserCredential } from '../../models/user-credential.model';

export interface UserCredentialRepository {
  findByUserId(userId: string): Promise<UserCredential | null>;
  create(userId: string, passwordHash: string, mustChangePassword?: boolean): Promise<UserCredential>;
  updatePassword(userId: string, passwordHash: string): Promise<UserCredential>;
}
