import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { CustomerTaxRegistration } from '../../models/customer-tax-registration.model';
import { CustomerTaxRegistrationQueries } from '../../queries/customer-tax-registration.queries';
import type { CreateCustomerTaxRegistrationInput } from '../../types/customer.types';
import type { CustomerTaxRegistrationRepository } from '../interfaces/customer-tax-registration.repository';

interface CustomerTaxRegistrationRow {
  id: string;
  customer_id: string;
  tax_type_id: string;
  registration_number: string | null;
  effective_date: string | null;
  expiry_date: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapRowToTaxRegistration(row: CustomerTaxRegistrationRow): CustomerTaxRegistration {
  return {
    id: row.id,
    customerId: row.customer_id,
    taxTypeId: row.tax_type_id,
    registrationNumber: row.registration_number,
    effectiveDate: row.effective_date,
    expiryDate: row.expiry_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresCustomerTaxRegistrationRepository implements CustomerTaxRegistrationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(customerId: string, input: CreateCustomerTaxRegistrationInput): Promise<CustomerTaxRegistration> {
    const result = await this.db.query<CustomerTaxRegistrationRow>(CustomerTaxRegistrationQueries.create, [
      customerId,
      input.taxTypeId,
      input.registrationNumber ?? null,
      input.effectiveDate ?? null,
      input.expiryDate ?? null,
    ]);
    return mapRowToTaxRegistration(result.rows[0]);
  }

  async findAllByCustomerId(customerId: string): Promise<CustomerTaxRegistration[]> {
    const result = await this.db.query<CustomerTaxRegistrationRow>(CustomerTaxRegistrationQueries.findAllByCustomerId, [customerId]);
    return result.rows.map(mapRowToTaxRegistration);
  }

  async deleteAllByCustomerId(customerId: string): Promise<void> {
    await this.db.query(CustomerTaxRegistrationQueries.deleteAllByCustomerId, [customerId]);
  }

  async findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeCustomerId: string | null,
  ): Promise<string | null> {
    const result = await this.db.query<{ customer_id: string }>(CustomerTaxRegistrationQueries.findDuplicateRegistrationNumberInOrganization, [
      organizationId,
      taxTypeId,
      registrationNumber,
      excludeCustomerId,
    ]);
    return result.rows[0]?.customer_id ?? null;
  }
}

export const customerTaxRegistrationRepository: CustomerTaxRegistrationRepository = new PostgresCustomerTaxRegistrationRepository(queryExecutor);
