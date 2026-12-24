import type { BranchContact } from '../../models/branch-contact.model';
import type { CreateBranchContactInput } from '../../types/branch.types';

export interface BranchContactRepository {
  create(branchId: string, input: CreateBranchContactInput, isPrimary: boolean): Promise<BranchContact>;
  findAllByBranchId(branchId: string): Promise<BranchContact[]>;
  deleteAllByBranchId(branchId: string): Promise<void>;
}
