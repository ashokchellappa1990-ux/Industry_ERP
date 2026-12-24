import type { Tenant } from '../../models/tenant.model';

export interface TenantRepository {
  create(tenantCode: string, tenantName: string): Promise<Tenant>;
  findForUser(userId: string): Promise<Tenant | null>;
}
