import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { Role } from '../../models/role.model';
import { RoleQueries } from '../../queries/role.queries';
import type { RoleRepository } from '../interfaces/role.repository';

interface RoleRow {
  id: string;
  role_code: string;
  role_name: string;
  description: string | null;
  is_system: boolean;
}

function mapRowToRole(row: RoleRow): Role {
  return {
    id: row.id,
    roleCode: row.role_code,
    roleName: row.role_name,
    description: row.description,
    isSystem: row.is_system,
  };
}

export class PostgresRoleRepository implements RoleRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findByCode(roleCode: string): Promise<Role | null> {
    const result = await this.db.query<RoleRow>(RoleQueries.findByCode, [roleCode]);
    return result.rows[0] ? mapRowToRole(result.rows[0]) : null;
  }
}

export const roleRepository: RoleRepository = new PostgresRoleRepository(queryExecutor);
