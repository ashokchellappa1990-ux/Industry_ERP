import type { BranchTaxRegistration } from '../../models/branch-tax-registration.model';
import type { CreateBranchTaxRegistrationInput } from '../../types/branch.types';

export interface BranchTaxRegistrationRepository {
  create(branchId: string, input: CreateBranchTaxRegistrationInput): Promise<BranchTaxRegistration>;
  findAllByBranchId(branchId: string): Promise<BranchTaxRegistration[]>;
  deleteAllByBranchId(branchId: string): Promise<void>;
  findDuplicateRegistrationNumberInOrganization(
    organizationId: string,
    taxTypeId: string,
    registrationNumber: string,
    excludeBranchId: string | null,
  ): Promise<string | null>;
}
