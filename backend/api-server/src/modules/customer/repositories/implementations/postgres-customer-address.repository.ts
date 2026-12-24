import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { CustomerAddress } from '../../models/customer-address.model';
import { CustomerAddressQueries } from '../../queries/customer-address.queries';
import type { CreateCustomerAddressInput } from '../../types/customer.types';
import type { CustomerAddressRepository } from '../interfaces/customer-address.repository';

interface CustomerAddressRow {
  id: string;
  customer_id: string;
  address_line_1: string;
  address_line_2: string | null;
  country_code: string;
  state_id: string;
  district: string | null;
  city: string;
  postal_code: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToAddress(row: CustomerAddressRow): CustomerAddress {
  return {
    id: row.id,
    customerId: row.customer_id,
    addressLine1: row.address_line_1,
    addressLine2: row.address_line_2,
    countryCode: row.country_code,
    stateId: row.state_id,
    district: row.district,
    city: row.city,
    postalCode: row.postal_code,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresCustomerAddressRepository implements CustomerAddressRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(customerId: string, input: CreateCustomerAddressInput, isPrimary: boolean): Promise<CustomerAddress> {
    const result = await this.db.query<CustomerAddressRow>(CustomerAddressQueries.create, [
      customerId,
      input.addressLine1,
      input.addressLine2 ?? null,
      input.countryCode,
      input.stateId,
      input.district ?? null,
      input.city,
      input.postalCode ?? null,
      isPrimary,
    ]);
    return mapRowToAddress(result.rows[0]);
  }

  async findAllByCustomerId(customerId: string): Promise<CustomerAddress[]> {
    const result = await this.db.query<CustomerAddressRow>(CustomerAddressQueries.findAllByCustomerId, [customerId]);
    return result.rows.map(mapRowToAddress);
  }

  async deleteAllByCustomerId(customerId: string): Promise<void> {
    await this.db.query(CustomerAddressQueries.deleteAllByCustomerId, [customerId]);
  }
}

export const customerAddressRepository: CustomerAddressRepository = new PostgresCustomerAddressRepository(queryExecutor);
