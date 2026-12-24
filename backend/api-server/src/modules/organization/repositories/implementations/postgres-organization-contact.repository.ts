import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationContact } from '../../models/organization-contact.model';
import { OrganizationContactQueries } from '../../queries/organization-contact.queries';
import type { CreateContactInput } from '../../types/organization.types';
import type { OrganizationContactRepository } from '../interfaces/organization-contact.repository';

interface OrganizationContactRow {
  id: string;
  organization_id: string;
  contact_person: string;
  email: string | null;
  mobile_number: string;
  alternate_mobile_number: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToContact(row: OrganizationContactRow): OrganizationContact {
  return {
    id: row.id,
    organizationId: row.organization_id,
    contactPerson: row.contact_person,
    email: row.email,
    mobileNumber: row.mobile_number,
    alternateMobileNumber: row.alternate_mobile_number,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresOrganizationContactRepository implements OrganizationContactRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(organizationId: string, input: CreateContactInput, isPrimary: boolean): Promise<OrganizationContact> {
    const result = await this.db.query<OrganizationContactRow>(OrganizationContactQueries.create, [
      organizationId,
      input.contactPerson,
      input.email ?? null,
      input.mobileNumber,
      input.alternateMobileNumber ?? null,
      isPrimary,
    ]);
    return mapRowToContact(result.rows[0]);
  }

  async findAllByOrganizationId(organizationId: string): Promise<OrganizationContact[]> {
    const result = await this.db.query<OrganizationContactRow>(OrganizationContactQueries.findAllByOrganizationId, [organizationId]);
    return result.rows.map(mapRowToContact);
  }

  async deleteAllByOrganizationId(organizationId: string): Promise<void> {
    await this.db.query(OrganizationContactQueries.deleteAllByOrganizationId, [organizationId]);
  }
}

export const organizationContactRepository: OrganizationContactRepository = new PostgresOrganizationContactRepository(queryExecutor);
