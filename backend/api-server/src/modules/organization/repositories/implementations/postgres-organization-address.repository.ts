import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationAddress } from '../../models/organization-address.model';
import { OrganizationAddressQueries } from '../../queries/organization-address.queries';
import type { CreateAddressInput } from '../../types/organization.types';
import type { OrganizationAddressRepository } from '../interfaces/organization-address.repository';

interface OrganizationAddressRow {
  id: string;
  organization_id: string;
  address_type_id: string;
  address_line_1: string;
  address_line_2: string | null;
  country_code: string;
  state_id: string;
  city: string;
  postal_code: string;
  landmark: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToAddress(row: OrganizationAddressRow): OrganizationAddress {
  return {
    id: row.id,
    organizationId: row.organization_id,
    addressTypeId: row.address_type_id,
    addressLine1: row.address_line_1,
    addressLine2: row.address_line_2,
    countryCode: row.country_code,
    stateId: row.state_id,
    city: row.city,
    postalCode: row.postal_code,
    landmark: row.landmark,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresOrganizationAddressRepository implements OrganizationAddressRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(organizationId: string, input: CreateAddressInput, isPrimary: boolean): Promise<OrganizationAddress> {
    const result = await this.db.query<OrganizationAddressRow>(OrganizationAddressQueries.create, [
      organizationId,
      input.addressTypeId,
      input.addressLine1,
      input.addressLine2 ?? null,
      input.countryCode,
      input.stateId,
      input.city,
      input.postalCode,
      input.landmark ?? null,
      isPrimary,
    ]);
    return mapRowToAddress(result.rows[0]);
  }

  async findAllByOrganizationId(organizationId: string): Promise<OrganizationAddress[]> {
    const result = await this.db.query<OrganizationAddressRow>(OrganizationAddressQueries.findAllByOrganizationId, [organizationId]);
    return result.rows.map(mapRowToAddress);
  }

  async deleteAllByOrganizationId(organizationId: string): Promise<void> {
    await this.db.query(OrganizationAddressQueries.deleteAllByOrganizationId, [organizationId]);
  }
}

export const organizationAddressRepository: OrganizationAddressRepository = new PostgresOrganizationAddressRepository(queryExecutor);
