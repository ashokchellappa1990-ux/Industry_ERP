import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { SupplierAddress } from '../../models/supplier-address.model';
import { SupplierAddressQueries } from '../../queries/supplier-address.queries';
import type { CreateSupplierAddressInput } from '../../types/supplier.types';
import type { SupplierAddressRepository } from '../interfaces/supplier-address.repository';

interface SupplierAddressRow {
  id: string;
  supplier_id: string;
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

function mapRowToAddress(row: SupplierAddressRow): SupplierAddress {
  return {
    id: row.id,
    supplierId: row.supplier_id,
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

export class PostgresSupplierAddressRepository implements SupplierAddressRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(supplierId: string, input: CreateSupplierAddressInput, isPrimary: boolean): Promise<SupplierAddress> {
    const result = await this.db.query<SupplierAddressRow>(SupplierAddressQueries.create, [
      supplierId,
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

  async findAllBySupplierId(supplierId: string): Promise<SupplierAddress[]> {
    const result = await this.db.query<SupplierAddressRow>(SupplierAddressQueries.findAllBySupplierId, [supplierId]);
    return result.rows.map(mapRowToAddress);
  }

  async deleteAllBySupplierId(supplierId: string): Promise<void> {
    await this.db.query(SupplierAddressQueries.deleteAllBySupplierId, [supplierId]);
  }
}

export const supplierAddressRepository: SupplierAddressRepository = new PostgresSupplierAddressRepository(queryExecutor);
