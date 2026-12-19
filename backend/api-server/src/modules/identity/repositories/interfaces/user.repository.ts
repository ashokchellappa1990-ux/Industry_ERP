import type { User } from '../../models/user.model';
import type { CreateUserInput } from '../../types/auth.types';

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(input: CreateUserInput): Promise<User>;
  updateLoginSuccess(id: string, loginAt: Date): Promise<void>;
  updateLoginFailure(id: string, failedLoginAttempts: number, lockedUntil: Date | null): Promise<void>;
}
