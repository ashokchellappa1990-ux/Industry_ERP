import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { BranchTaxRegistration } from '../../models/branch-tax-registration.model';
import { BranchTaxRegistrationQueries } from '../../queries/branch-tax-registration.queries';
import type { CreateBranchTaxRegistrationInput } from '../../types/branch.types';
import type { BranchTaxRegistrationRepository } from '../interfaces/branch-tax-registration.repository';

interface BranchTaxRegistrationRow {
  id: string;
  branch_id: string;
  tax_type_id: string;
  registration_number: string | null;
  effective_date: string | null;
  expiry_date: string | null;
  created_at: Date;
  updated_at: Date;
}

function mapRowToTaxRegistration(row: BranchTaxRegistrationRow): BranchTaxRegistration {
  return {
    id: row.id,
    branchId: row.branch_id,
    taxTypeId: row.tax_type_id,
    registrationNumber: row.registration_number,
    effectiveDate: row.effective_date,
    expiryDate: row.expiry_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresBranchTaxRegistrationRepository implements BranchTaxRegistrationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(branchId: string, input: CreateBranchTaxRegistrationInput): Promise<BranchTaxRegistration> {
    const result = await this.db.query<BranchTaxRegistrationRow>(BranchTaxRegistrationQueries.create, [
      branchId,
      input.taxTypeId,
      input.registrationNumber ?? null,
      input.effectiveDate ?? null,
      input.expiryDate ?? null,
    ]);
    return mapRowToTaxRegistration(result.rows[0]);
  }

  async findAllByBranchId(branchId: string): Promise<BranchTaxRegistration[]> {
    const result = await this.db.query<BranchTaxRegistrationRow>(BranchTaxRegistrationQueries.findAllByBranchId, [branchId]);
    return result.rows.map(mapRowToTaxRegistration);
  }

  async deleteAllByBranchId(branchId: string): Promise<void> {
    await this.db.query(BranchTaxRegistrationQueries.deleteAllByBranchId, [branchId]);
  }

  async findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeBranchId: string | null,
  ): Promise<string | null> {
    const result = await this.db.query<{ branch_id: string }>(BranchTaxRegistrationQueries.findDuplicateRegistrationNumberInOrganization, [
      organizationId,
      taxTypeId,
      registrationNumber,
      excludeBranchId,
    ]);
    return result.rows[0]?.branch_id ?? null;
  }
}

export const branchTaxRegistrationRepository: BranchTaxRegistrationRepository = new PostgresBranchTaxRegistrationRepository(queryExecutor);
