import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { Branch, BranchListItem, BranchListQuery, BranchListResult, BranchSummaryCounts } from '../../models/branch.model';
import type { CreateBranchInput, UpdateBranchInput } from '../../types/branch.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface BranchRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  clearOtherPrimaryBranches(organizationId: string, excludeBranchId?: string): Promise<void>;
  list(userId: string, query: BranchListQuery): Promise<BranchListResult>;
  summaryCounts(userId: string): Promise<BranchSummaryCounts>;
  create(input: CreateBranchInput, createdBy: string): Promise<Branch>;
  update(branchId: string, input: UpdateBranchInput, updatedBy: string): Promise<Branch>;
  updateStatus(branchId: string, status: 'active' | 'inactive', updatedBy: string): Promise<Branch>;
  findById(branchId: string): Promise<Branch | null>;
  findListItemById(branchId: string): Promise<BranchListItem | null>;
  findByIdForUser(branchId: string, userId: string): Promise<Branch | null>;
  findActiveByOrganizationIdExcludingSelf(organizationId: string, excludeBranchId?: string): Promise<{ id: string; branchName: string; branchCode: string }[]>;
}
