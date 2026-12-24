import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { WarehouseAddress } from '../../models/warehouse-address.model';
import { WarehouseAddressQueries } from '../../queries/warehouse-address.queries';
import type { CreateWarehouseAddressInput } from '../../types/warehouse.types';
import type { WarehouseAddressRepository } from '../interfaces/warehouse-address.repository';

interface WarehouseAddressRow {
  id: string;
  warehouse_id: string;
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

function mapRowToAddress(row: WarehouseAddressRow): WarehouseAddress {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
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

export class PostgresWarehouseAddressRepository implements WarehouseAddressRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(warehouseId: string, input: CreateWarehouseAddressInput, isPrimary: boolean): Promise<WarehouseAddress> {
    const result = await this.db.query<WarehouseAddressRow>(WarehouseAddressQueries.create, [
      warehouseId,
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

  async findAllByWarehouseId(warehouseId: string): Promise<WarehouseAddress[]> {
    const result = await this.db.query<WarehouseAddressRow>(WarehouseAddressQueries.findAllByWarehouseId, [warehouseId]);
    return result.rows.map(mapRowToAddress);
  }

  async deleteAllByWarehouseId(warehouseId: string): Promise<void> {
    await this.db.query(WarehouseAddressQueries.deleteAllByWarehouseId, [warehouseId]);
  }
}

export const warehouseAddressRepository: WarehouseAddressRepository = new PostgresWarehouseAddressRepository(queryExecutor);
