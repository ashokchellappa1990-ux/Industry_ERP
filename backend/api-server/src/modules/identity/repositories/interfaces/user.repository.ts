import type { User } from '../../models/user.model';
import type { CreateUserInput } from '../../types/auth.types';

export interface UpdateUserProfileRow {
  fullName: string;
  email: string;
  mobileNumber: string;
}

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  existsByUsername(username: string): Promise<boolean>;
  create(input: CreateUserInput): Promise<User>;
  updateProfile(id: string, input: UpdateUserProfileRow): Promise<User | null>;
  updateLoginSuccess(id: string, loginAt: Date): Promise<void>;
  updateLoginFailure(id: string, failedLoginAttempts: number, lockedUntil: Date | null): Promise<void>;
}
