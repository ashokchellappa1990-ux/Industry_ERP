import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { SupplierContact } from '../../models/supplier-contact.model';
import { SupplierContactQueries } from '../../queries/supplier-contact.queries';
import type { CreateSupplierContactInput } from '../../types/supplier.types';
import type { SupplierContactRepository } from '../interfaces/supplier-contact.repository';

interface SupplierContactRow {
  id: string;
  supplier_id: string;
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

function mapRowToContact(row: SupplierContactRow): SupplierContact {
  return {
    id: row.id,
    supplierId: row.supplier_id,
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

export class PostgresSupplierContactRepository implements SupplierContactRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(supplierId: string, input: CreateSupplierContactInput, isPrimary: boolean): Promise<SupplierContact> {
    const result = await this.db.query<SupplierContactRow>(SupplierContactQueries.create, [
      supplierId,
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

  async findAllBySupplierId(supplierId: string): Promise<SupplierContact[]> {
    const result = await this.db.query<SupplierContactRow>(SupplierContactQueries.findAllBySupplierId, [supplierId]);
    return result.rows.map(mapRowToContact);
  }

  async deleteAllBySupplierId(supplierId: string): Promise<void> {
    await this.db.query(SupplierContactQueries.deleteAllBySupplierId, [supplierId]);
  }
}

export const supplierContactRepository: SupplierContactRepository = new PostgresSupplierContactRepository(queryExecutor);
