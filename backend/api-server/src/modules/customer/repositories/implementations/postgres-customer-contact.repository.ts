import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { CustomerContact } from '../../models/customer-contact.model';
import { CustomerContactQueries } from '../../queries/customer-contact.queries';
import type { CreateCustomerContactInput } from '../../types/customer.types';
import type { CustomerContactRepository } from '../interfaces/customer-contact.repository';

interface CustomerContactRow {
  id: string;
  customer_id: string;
  contact_person: string;
  designation: string | null;
  mobile_number: string | null;
  alternate_mobile_number: string | null;
  email: string | null;
  landline_number: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToContact(row: CustomerContactRow): CustomerContact {
  return {
    id: row.id,
    customerId: row.customer_id,
    contactPerson: row.contact_person,
    designation: row.designation,
    mobileNumber: row.mobile_number,
    alternateMobileNumber: row.alternate_mobile_number,
    email: row.email,
    landlineNumber: row.landline_number,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresCustomerContactRepository implements CustomerContactRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(customerId: string, input: CreateCustomerContactInput, isPrimary: boolean): Promise<CustomerContact> {
    const result = await this.db.query<CustomerContactRow>(CustomerContactQueries.create, [
      customerId,
      input.contactPerson,
      input.designation ?? null,
      input.mobileNumber ?? null,
      input.alternateMobileNumber ?? null,
      input.email ?? null,
      input.landlineNumber ?? null,
      isPrimary,
    ]);
    return mapRowToContact(result.rows[0]);
  }

  async findAllByCustomerId(customerId: string): Promise<CustomerContact[]> {
    const result = await this.db.query<CustomerContactRow>(CustomerContactQueries.findAllByCustomerId, [customerId]);
    return result.rows.map(mapRowToContact);
  }

  async deleteAllByCustomerId(customerId: string): Promise<void> {
    await this.db.query(CustomerContactQueries.deleteAllByCustomerId, [customerId]);
  }
}

export const customerContactRepository: CustomerContactRepository = new PostgresCustomerContactRepository(queryExecutor);
