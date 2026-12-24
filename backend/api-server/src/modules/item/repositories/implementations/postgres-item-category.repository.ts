import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { ItemCategory } from '../../models/item-category.model';
import { ItemCategoryQueries } from '../../queries/item-category.queries';
import type { CreateItemCategoryInput, ItemCategoryRepository } from '../interfaces/item-category.repository';

interface ItemCategoryRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  parent_category_id: string | null;
  category_name: string;
  category_code: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRowToItemCategory(row: ItemCategoryRow): ItemCategory {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    parentCategoryId: row.parent_category_id,
    categoryName: row.category_name,
    categoryCode: row.category_code,
    description: row.description,
    displayOrder: row.display_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresItemCategoryRepository implements ItemCategoryRepository {
  constructor(private readonly db: DatabaseClient) {}

  async listByOrganization(organizationId: string): Promise<ItemCategory[]> {
    const result = await this.db.query<ItemCategoryRow>(ItemCategoryQueries.listByOrganization, [organizationId]);
    return result.rows.map(mapRowToItemCategory);
  }

  async create(input: CreateItemCategoryInput, createdBy: string): Promise<ItemCategory> {
    const result = await this.db.query<ItemCategoryRow>(ItemCategoryQueries.create, [
      input.organizationId,
      input.parentCategoryId ?? null,
      input.categoryName,
      input.categoryCode,
      createdBy,
    ]);
    return mapRowToItemCategory(result.rows[0]);
  }

  async findById(categoryId: string): Promise<ItemCategory | null> {
    const result = await this.db.query<ItemCategoryRow>(ItemCategoryQueries.findById, [categoryId]);
    return result.rows[0] ? mapRowToItemCategory(result.rows[0]) : null;
  }
}

export const itemCategoryRepository: ItemCategoryRepository = new PostgresItemCategoryRepository(queryExecutor);
