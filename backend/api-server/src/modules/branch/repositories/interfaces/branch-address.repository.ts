import type { BranchAddress } from '../../models/branch-address.model';
import type { CreateBranchAddressInput } from '../../types/branch.types';

export interface BranchAddressRepository {
  create(branchId: string, input: CreateBranchAddressInput, isPrimary: boolean): Promise<BranchAddress>;
  findAllByBranchId(branchId: string): Promise<BranchAddress[]>;
  deleteAllByBranchId(branchId: string): Promise<void>;
}
