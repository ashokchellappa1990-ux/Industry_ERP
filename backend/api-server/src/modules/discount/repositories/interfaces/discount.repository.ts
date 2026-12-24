import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  Discount,
  DiscountListItem,
  DiscountListQuery,
  DiscountListResult,
  DiscountStatus,
  DiscountSummaryCounts,
} from '../../models/discount.model';
import type { CreateDiscountInput, UpdateDiscountInput } from '../../types/discount.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface AccessibleBranch {
  id: string;
  organizationId: string;
  branchName: string;
  branchStatus: 'active' | 'inactive';
}

export interface ReferencedCustomer {
  id: string;
  organizationId: string;
  customerName: string;
  customerStatus: 'active' | 'inactive';
}

export interface ReferencedItem {
  id: string;
  organizationId: string;
  itemName: string;
  itemStatus: 'active' | 'inactive';
}

export interface DiscountRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  findCustomerById(customerId: string): Promise<ReferencedCustomer | null>;
  findItemById(itemId: string): Promise<ReferencedItem | null>;
  list(userId: string, query: DiscountListQuery): Promise<DiscountListResult>;
  summaryCounts(userId: string): Promise<DiscountSummaryCounts>;
  create(input: CreateDiscountInput, createdBy: string): Promise<Discount>;
  update(discountId: string, input: UpdateDiscountInput, updatedBy: string): Promise<Discount>;
  updateStatus(discountId: string, status: DiscountStatus, updatedBy: string): Promise<Discount>;
  findById(discountId: string): Promise<Discount | null>;
  findListItemById(discountId: string): Promise<DiscountListItem | null>;
  findByIdForUser(discountId: string, userId: string): Promise<Discount | null>;
}
