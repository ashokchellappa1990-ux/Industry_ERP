import type { ItemCategory } from '../../models/item-category.model';

export interface CreateItemCategoryInput {
  organizationId: string;
  parentCategoryId?: string;
  categoryName: string;
  categoryCode: string;
}

export interface ItemCategoryRepository {
  listByOrganization(organizationId: string): Promise<ItemCategory[]>;
  create(input: CreateItemCategoryInput, createdBy: string): Promise<ItemCategory>;
  findById(categoryId: string): Promise<ItemCategory | null>;
}
