import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { WarehouseContact } from '../../models/warehouse-contact.model';
import { WarehouseContactQueries } from '../../queries/warehouse-contact.queries';
import type { CreateWarehouseContactInput } from '../../types/warehouse.types';
import type { WarehouseContactRepository } from '../interfaces/warehouse-contact.repository';

interface WarehouseContactRow {
  id: string;
  warehouse_id: string;
  contact_person: string;
  mobile_number: string | null;
  email: string | null;
  landline_number: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToContact(row: WarehouseContactRow): WarehouseContact {
  return {
    id: row.id,
    warehouseId: row.warehouse_id,
    contactPerson: row.contact_person,
    mobileNumber: row.mobile_number,
    email: row.email,
    landlineNumber: row.landline_number,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresWarehouseContactRepository implements WarehouseContactRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(warehouseId: string, input: CreateWarehouseContactInput, isPrimary: boolean): Promise<WarehouseContact> {
    const result = await this.db.query<WarehouseContactRow>(WarehouseContactQueries.create, [
      warehouseId,
      input.contactPerson,
      input.mobileNumber ?? null,
      input.email ?? null,
      input.landlineNumber ?? null,
      isPrimary,
    ]);
    return mapRowToContact(result.rows[0]);
  }

  async findAllByWarehouseId(warehouseId: string): Promise<WarehouseContact[]> {
    const result = await this.db.query<WarehouseContactRow>(WarehouseContactQueries.findAllByWarehouseId, [warehouseId]);
    return result.rows.map(mapRowToContact);
  }

  async deleteAllByWarehouseId(warehouseId: string): Promise<void> {
    await this.db.query(WarehouseContactQueries.deleteAllByWarehouseId, [warehouseId]);
  }
}

export const warehouseContactRepository: WarehouseContactRepository = new PostgresWarehouseContactRepository(queryExecutor);
