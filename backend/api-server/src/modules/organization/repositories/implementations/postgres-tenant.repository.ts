import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { Tenant, TenantStatus } from '../../models/tenant.model';
import { TenantQueries } from '../../queries/tenant.queries';
import type { TenantRepository } from '../interfaces/tenant.repository';

interface TenantRow {
  id: string;
  tenant_code: string;
  tenant_name: string;
  tenant_status: TenantStatus;
  created_at: Date;
  updated_at: Date;
}

function mapRowToTenant(row: TenantRow): Tenant {
  return {
    id: row.id,
    tenantCode: row.tenant_code,
    tenantName: row.tenant_name,
    tenantStatus: row.tenant_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresTenantRepository implements TenantRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(tenantCode: string, tenantName: string): Promise<Tenant> {
    const result = await this.db.query<TenantRow>(TenantQueries.create, [tenantCode, tenantName]);
    return mapRowToTenant(result.rows[0]);
  }

  async findForUser(userId: string): Promise<Tenant | null> {
    const result = await this.db.query<TenantRow>(TenantQueries.findForUser, [userId]);
    return result.rows[0] ? mapRowToTenant(result.rows[0]) : null;
  }
}

export const tenantRepository: TenantRepository = new PostgresTenantRepository(queryExecutor);
