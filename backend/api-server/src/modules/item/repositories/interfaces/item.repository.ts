import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { Item, ItemListItem, ItemListQuery, ItemListResult, ItemSummaryCounts } from '../../models/item.model';
import type { CreateItemInput, UpdateItemInput } from '../../types/item.types';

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

export interface ItemRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  list(userId: string, query: ItemListQuery): Promise<ItemListResult>;
  summaryCounts(userId: string): Promise<ItemSummaryCounts>;
  create(input: CreateItemInput, createdBy: string): Promise<Item>;
  update(itemId: string, input: UpdateItemInput, updatedBy: string): Promise<Item>;
  updateStatus(itemId: string, status: 'active' | 'inactive', updatedBy: string): Promise<Item>;
  updateImageMeta(itemId: string, fileName: string, mimeType: string, sizeBytes: number): Promise<void>;
  findById(itemId: string): Promise<Item | null>;
  findListItemById(itemId: string): Promise<ItemListItem | null>;
  findByIdForUser(itemId: string, userId: string): Promise<Item | null>;
}
