import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { PurchaseConfig } from '../../models/purchase-config.model';
import { PurchaseConfigQueries } from '../../queries/purchase-config.queries';
import type { UpdatePurchaseConfigInput } from '../../types/purchase-config.types';
import type { AccessibleOrganization, PurchaseConfigRepository } from '../interfaces/purchase-config.repository';

interface PurchaseConfigRow {
  id: string;
  organization_id: string;
  enable_transit_pass: boolean;
  transit_pass_rate_per_kg: string;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: PurchaseConfigRow): PurchaseConfig {
  return {
    id: row.id,
    organizationId: row.organization_id,
    enableTransitPass: row.enable_transit_pass,
    transitPassRatePerKg: row.transit_pass_rate_per_kg,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresPurchaseConfigRepository implements PurchaseConfigRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(PurchaseConfigQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  async getOrCreate(organizationId: string, userId: string): Promise<PurchaseConfig> {
    await this.db.query(PurchaseConfigQueries.ensureDefaultRow, [organizationId, userId]);
    const result = await this.db.query<PurchaseConfigRow>(PurchaseConfigQueries.findByOrganizationId, [organizationId]);
    const row = result.rows[0];
    if (!row) {
      throw new Error('Purchase config could not be created or re-read immediately afterwards');
    }
    return mapRow(row);
  }

  async update(input: UpdatePurchaseConfigInput, userId: string): Promise<PurchaseConfig> {
    await this.db.query(PurchaseConfigQueries.updateConfig, [input.organizationId, input.enableTransitPass, input.transitPassRatePerKg, userId]);
    const result = await this.db.query<PurchaseConfigRow>(PurchaseConfigQueries.findByOrganizationId, [input.organizationId]);
    const row = result.rows[0];
    if (!row) {
      throw new Error('Purchase config was updated but could not be re-read immediately afterwards');
    }
    return mapRow(row);
  }
}

export const purchaseConfigRepository: PurchaseConfigRepository = new PostgresPurchaseConfigRepository(queryExecutor);
