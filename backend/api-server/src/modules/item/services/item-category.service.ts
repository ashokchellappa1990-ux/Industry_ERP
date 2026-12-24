import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { ItemCategory } from '../models/item-category.model';
import type { ItemCategoryRepository } from '../repositories/interfaces/item-category.repository';
import type { ItemRepository } from '../repositories/interfaces/item.repository';

export interface CreateItemCategoryRequest {
  organizationId: string;
  categoryName: string;
  parentCategoryId?: string;
}

const CATEGORY_UNIQUE_CONSTRAINTS = new Set(['uq_item_categories_org_root_name', 'uq_item_categories_org_parent_name']);

function slugifyCategoryName(categoryName: string): string {
  const slug = categoryName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug.length > 0 ? slug.slice(0, 50) : 'CATEGORY';
}

export class ItemCategoryService {
  constructor(
    private readonly itemCategoryRepository: ItemCategoryRepository,
    private readonly itemRepository: ItemRepository,
  ) {}

  async listCategories(userId: string, organizationId: string): Promise<ItemCategory[]> {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    return this.itemCategoryRepository.listByOrganization(organizationId);
  }

  async createCategory(userId: string, input: CreateItemCategoryRequest): Promise<ItemCategory> {
    const organization = await this.requireAccessibleOrganization(input.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'CREATE');

    if (input.parentCategoryId) {
      const parent = await this.itemCategoryRepository.findById(input.parentCategoryId);
      if (!parent || parent.organizationId !== organization.id) {
        throw new ValidationError([{ field: 'parentCategoryId', message: 'Selected parent category does not belong to the selected organization' }]);
      }
    }

    try {
      return await this.itemCategoryRepository.create(
        {
          organizationId: input.organizationId,
          parentCategoryId: input.parentCategoryId,
          categoryName: input.categoryName,
          categoryCode: slugifyCategoryName(input.categoryName),
        },
        userId,
      );
    } catch (error) {
      if (isUniqueViolation(error) && error.constraint && CATEGORY_UNIQUE_CONSTRAINTS.has(error.constraint)) {
        throw new ConflictError('A category with this name already exists at this level', [
          { field: 'categoryName', message: 'A category with this name already exists at this level' },
        ]);
      }
      throw error;
    }
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'ITEM', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.itemRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }
}
