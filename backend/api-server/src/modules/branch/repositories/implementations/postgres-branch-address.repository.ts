import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { BranchAddress } from '../../models/branch-address.model';
import { BranchAddressQueries } from '../../queries/branch-address.queries';
import type { CreateBranchAddressInput } from '../../types/branch.types';
import type { BranchAddressRepository } from '../interfaces/branch-address.repository';

interface BranchAddressRow {
  id: string;
  branch_id: string;
  address_line_1: string;
  address_line_2: string | null;
  country_code: string;
  state_id: string;
  district: string | null;
  city: string;
  postal_code: string;
  latitude: string | null;
  longitude: string | null;
  is_primary: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToAddress(row: BranchAddressRow): BranchAddress {
  return {
    id: row.id,
    branchId: row.branch_id,
    addressLine1: row.address_line_1,
    addressLine2: row.address_line_2,
    countryCode: row.country_code,
    stateId: row.state_id,
    district: row.district,
    city: row.city,
    postalCode: row.postal_code,
    latitude: row.latitude !== null ? Number(row.latitude) : null,
    longitude: row.longitude !== null ? Number(row.longitude) : null,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresBranchAddressRepository implements BranchAddressRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(branchId: string, input: CreateBranchAddressInput, isPrimary: boolean): Promise<BranchAddress> {
    const result = await this.db.query<BranchAddressRow>(BranchAddressQueries.create, [
      branchId,
      input.addressLine1,
      input.addressLine2 ?? null,
      input.countryCode,
      input.stateId,
      input.district ?? null,
      input.city,
      input.postalCode,
      input.latitude ?? null,
      input.longitude ?? null,
      isPrimary,
    ]);
    return mapRowToAddress(result.rows[0]);
  }

  async findAllByBranchId(branchId: string): Promise<BranchAddress[]> {
    const result = await this.db.query<BranchAddressRow>(BranchAddressQueries.findAllByBranchId, [branchId]);
    return result.rows.map(mapRowToAddress);
  }

  async deleteAllByBranchId(branchId: string): Promise<void> {
    await this.db.query(BranchAddressQueries.deleteAllByBranchId, [branchId]);
  }
}

export const branchAddressRepository: BranchAddressRepository = new PostgresBranchAddressRepository(queryExecutor);
