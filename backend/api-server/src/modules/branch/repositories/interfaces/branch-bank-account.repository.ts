import type { BranchBankAccountMasked } from '../../models/branch-bank-account.model';
import type { CreateBankAccountInput } from '../../types/branch.types';

export interface BranchBankAccountRepository {
  create(branchId: string, input: CreateBankAccountInput): Promise<BranchBankAccountMasked>;
  findAllByBranchId(branchId: string): Promise<BranchBankAccountMasked[]>;
  deleteAllByBranchId(branchId: string): Promise<void>;
  findFullNumberByIdForUser(bankAccountId: string, userId: string): Promise<{ accountNumber: string; branchId: string } | null>;
}
