import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationTaxRegistration } from '../../models/organization-tax-registration.model';
import { OrganizationTaxRegistrationQueries } from '../../queries/organization-tax-registration.queries';
import type { CreateTaxRegistrationInput } from '../../types/organization.types';
import type { OrganizationTaxRegistrationRepository } from '../interfaces/organization-tax-registration.repository';

interface OrganizationTaxRegistrationRow {
  id: string;
  organization_id: string;
  tax_type_id: string;
  registration_number: string | null;
  registration_status_id: string;
  effective_date: string | null;
  expiry_date: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapRowToTaxRegistration(row: OrganizationTaxRegistrationRow): OrganizationTaxRegistration {
  return {
    id: row.id,
    organizationId: row.organization_id,
    taxTypeId: row.tax_type_id,
    registrationNumber: row.registration_number,
    registrationStatusId: row.registration_status_id,
    effectiveDate: row.effective_date,
    expiryDate: row.expiry_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresOrganizationTaxRegistrationRepository implements OrganizationTaxRegistrationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(organizationId: string, input: CreateTaxRegistrationInput): Promise<OrganizationTaxRegistration> {
    const result = await this.db.query<OrganizationTaxRegistrationRow>(OrganizationTaxRegistrationQueries.create, [
      organizationId,
      input.taxTypeId,
      input.registrationNumber ?? null,
      input.registrationStatusId,
      input.effectiveDate ?? null,
      input.expiryDate ?? null,
    ]);
    return mapRowToTaxRegistration(result.rows[0]);
  }

  async findAllByOrganizationId(organizationId: string): Promise<OrganizationTaxRegistration[]> {
    const result = await this.db.query<OrganizationTaxRegistrationRow>(OrganizationTaxRegistrationQueries.findAllByOrganizationId, [organizationId]);
    return result.rows.map(mapRowToTaxRegistration);
  }

  async deleteAllByOrganizationId(organizationId: string): Promise<void> {
    await this.db.query(OrganizationTaxRegistrationQueries.deleteAllByOrganizationId, [organizationId]);
  }
}

export const organizationTaxRegistrationRepository: OrganizationTaxRegistrationRepository = new PostgresOrganizationTaxRegistrationRepository(
  queryExecutor,
);
