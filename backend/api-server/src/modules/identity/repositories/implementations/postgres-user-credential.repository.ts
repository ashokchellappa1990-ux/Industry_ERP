import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { UserCredential } from '../../models/user-credential.model';
import { UserCredentialQueries } from '../../queries/user-credential.queries';
import type { UserCredentialRepository } from '../interfaces/user-credential.repository';

interface UserCredentialRow {
  id: string;
  user_id: string;
  password_hash: string;
  password_changed_at: Date | null;
  must_change_password: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToUserCredential(row: UserCredentialRow): UserCredential {
  return {
    id: row.id,
    userId: row.user_id,
    passwordHash: row.password_hash,
    passwordChangedAt: row.password_changed_at,
    mustChangePassword: row.must_change_password,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresUserCredentialRepository implements UserCredentialRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findByUserId(userId: string): Promise<UserCredential | null> {
    const result = await this.db.query<UserCredentialRow>(UserCredentialQueries.findByUserId, [userId]);
    return result.rows[0] ? mapRowToUserCredential(result.rows[0]) : null;
  }

  async create(userId: string, passwordHash: string, mustChangePassword = false): Promise<UserCredential> {
    const result = await this.db.query<UserCredentialRow>(UserCredentialQueries.create, [userId, passwordHash, mustChangePassword]);
    return mapRowToUserCredential(result.rows[0]);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<UserCredential> {
    const result = await this.db.query<UserCredentialRow>(UserCredentialQueries.updatePassword, [userId, passwordHash]);
    return mapRowToUserCredential(result.rows[0]);
  }
}

export const userCredentialRepository: UserCredentialRepository = new PostgresUserCredentialRepository(queryExecutor);
