import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { SupplierTaxRegistration } from '../../models/supplier-tax-registration.model';
import { SupplierTaxRegistrationQueries } from '../../queries/supplier-tax-registration.queries';
import type { CreateSupplierTaxRegistrationInput } from '../../types/supplier.types';
import type { SupplierTaxRegistrationRepository } from '../interfaces/supplier-tax-registration.repository';

interface SupplierTaxRegistrationRow {
  id: string;
  supplier_id: string;
  tax_type_id: string;
  registration_number: string | null;
  effective_date: string | null;
  expiry_date: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapRowToTaxRegistration(row: SupplierTaxRegistrationRow): SupplierTaxRegistration {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    taxTypeId: row.tax_type_id,
    registrationNumber: row.registration_number,
    effectiveDate: row.effective_date,
    expiryDate: row.expiry_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresSupplierTaxRegistrationRepository implements SupplierTaxRegistrationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(supplierId: string, input: CreateSupplierTaxRegistrationInput): Promise<SupplierTaxRegistration> {
    const result = await this.db.query<SupplierTaxRegistrationRow>(SupplierTaxRegistrationQueries.create, [
      supplierId,
      input.taxTypeId,
      input.registrationNumber ?? null,
      input.effectiveDate ?? null,
      input.expiryDate ?? null,
    ]);
    return mapRowToTaxRegistration(result.rows[0]);
  }

  async findAllBySupplierId(supplierId: string): Promise<SupplierTaxRegistration[]> {
    const result = await this.db.query<SupplierTaxRegistrationRow>(SupplierTaxRegistrationQueries.findAllBySupplierId, [supplierId]);
    return result.rows.map(mapRowToTaxRegistration);
  }

  async deleteAllBySupplierId(supplierId: string): Promise<void> {
    await this.db.query(SupplierTaxRegistrationQueries.deleteAllBySupplierId, [supplierId]);
  }

  async findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeSupplierId: string | null,
  ): Promise<string | null> {
    const result = await this.db.query<{ supplier_id: string }>(SupplierTaxRegistrationQueries.findDuplicateRegistrationNumberInOrganization, [
      organizationId,
      taxTypeId,
      registrationNumber,
      excludeSupplierId,
    ]);
    return result.rows[0]?.supplier_id ?? null;
  }
}

export const supplierTaxRegistrationRepository: SupplierTaxRegistrationRepository = new PostgresSupplierTaxRegistrationRepository(queryExecutor);
