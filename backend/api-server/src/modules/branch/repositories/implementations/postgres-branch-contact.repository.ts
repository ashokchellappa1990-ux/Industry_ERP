import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { BranchContact } from '../../models/branch-contact.model';
import { BranchContactQueries } from '../../queries/branch-contact.queries';
import type { CreateBranchContactInput } from '../../types/branch.types';
import type { BranchContactRepository } from '../interfaces/branch-contact.repository';

interface BranchContactRow {
  id: string;
  branch_id: string;
  contact_person: string;
  designation: string | null;
  mobile_number: string;
  alternate_mobile_number: string | null;
  email: string | null;
  landline_number: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToContact(row: BranchContactRow): BranchContact {
  return {
    id: row.id,
    branchId: row.branch_id,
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

export class PostgresBranchContactRepository implements BranchContactRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(branchId: string, input: CreateBranchContactInput, isPrimary: boolean): Promise<BranchContact> {
    const result = await this.db.query<BranchContactRow>(BranchContactQueries.create, [
      branchId,
      input.contactPerson,
      input.designation ?? null,
      input.mobileNumber,
      input.alternateMobileNumber ?? null,
      input.email ?? null,
      input.landlineNumber ?? null,
      isPrimary,
    ]);
    return mapRowToContact(result.rows[0]);
  }

  async findAllByBranchId(branchId: string): Promise<BranchContact[]> {
    const result = await this.db.query<BranchContactRow>(BranchContactQueries.findAllByBranchId, [branchId]);
    return result.rows.map(mapRowToContact);
  }

  async deleteAllByBranchId(branchId: string): Promise<void> {
    await this.db.query(BranchContactQueries.deleteAllByBranchId, [branchId]);
  }
}

export const branchContactRepository: BranchContactRepository = new PostgresBranchContactRepository(queryExecutor);
