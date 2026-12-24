import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { AccountStatus, User } from '../../models/user.model';
import type { CreateUserInput } from '../../types/auth.types';
import { UserQueries } from '../../queries/user.queries';
import type { UpdateUserProfileRow, UserRepository } from '../interfaces/user.repository';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  mobile_number: string;
  full_name: string;
  account_status: AccountStatus;
  email_verified_at: Date | null;
  failed_login_attempts: number;
  locked_until: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function mapRowToUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    mobileNumber: row.mobile_number,
    fullName: row.full_name,
    accountStatus: row.account_status,
    emailVerifiedAt: row.email_verified_at,
    failedLoginAttempts: row.failed_login_attempts,
    lockedUntil: row.locked_until,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findById(id: string): Promise<User | null> {
    const result = await this.db.query<UserRow>(UserQueries.findById, [id]);
    return result.rows[0] ? mapRowToUser(result.rows[0]) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.db.query<UserRow>(UserQueries.findByEmail, [email]);
    return result.rows[0] ? mapRowToUser(result.rows[0]) : null;
  }

  async existsByUsername(username: string): Promise<boolean> {
    const result = await this.db.query(UserQueries.existsByUsername, [username]);
    return result.rows.length > 0;
  }

  async create(input: CreateUserInput): Promise<User> {
    const result = await this.db.query<UserRow>(UserQueries.create, [
      input.username,
      input.email,
      input.mobileNumber,
      input.fullName,
      input.accountStatus,
    ]);
    return mapRowToUser(result.rows[0]);
  }

  async updateProfile(id: string, input: UpdateUserProfileRow): Promise<User | null> {
    const result = await this.db.query<UserRow>(UserQueries.updateProfile, [id, input.fullName, input.email, input.mobileNumber]);
    return result.rows[0] ? mapRowToUser(result.rows[0]) : null;
  }

  async updateLoginSuccess(id: string, loginAt: Date): Promise<void> {
    await this.db.query(UserQueries.updateLoginSuccess, [id, loginAt]);
  }

  async updateLoginFailure(id: string, failedLoginAttempts: number, lockedUntil: Date | null): Promise<void> {
    await this.db.query(UserQueries.updateLoginFailure, [id, failedLoginAttempts, lockedUntil]);
  }
}

export const userRepository: UserRepository = new PostgresUserRepository(queryExecutor);
