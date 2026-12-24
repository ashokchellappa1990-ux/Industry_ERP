import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { ItemTaxSlab } from '../../models/item-tax-slab.model';
import { ItemTaxSlabQueries } from '../../queries/item-tax-slab.queries';
import type { CreateItemTaxSlabInput } from '../../types/item.types';
import type { ItemTaxSlabRepository } from '../interfaces/item-tax-slab.repository';

interface ItemTaxSlabRow {
  id: string;
  item_id: string;
  min_value: string;
  max_value: string | null;
  gst_percent: string;
  display_order: number;
  created_at: Date;
  updated_at: Date;
}

function mapRowToItemTaxSlab(row: ItemTaxSlabRow): ItemTaxSlab {
  return {
    id: row.id,
    itemId: row.item_id,
    minValue: row.min_value,
    maxValue: row.max_value,
    gstPercent: row.gst_percent,
    displayOrder: row.display_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresItemTaxSlabRepository implements ItemTaxSlabRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(itemId: string, input: CreateItemTaxSlabInput, displayOrder: number): Promise<ItemTaxSlab> {
    const result = await this.db.query<ItemTaxSlabRow>(ItemTaxSlabQueries.create, [
      itemId,
      input.minValue,
      input.maxValue ?? null,
      input.gstPercent,
      displayOrder,
    ]);
    return mapRowToItemTaxSlab(result.rows[0]);
  }

  async findAllByItemId(itemId: string): Promise<ItemTaxSlab[]> {
    const result = await this.db.query<ItemTaxSlabRow>(ItemTaxSlabQueries.findAllByItemId, [itemId]);
    return result.rows.map(mapRowToItemTaxSlab);
  }

  async deleteAllByItemId(itemId: string): Promise<void> {
    await this.db.query(ItemTaxSlabQueries.deleteAllByItemId, [itemId]);
  }
}

export const itemTaxSlabRepository: ItemTaxSlabRepository = new PostgresItemTaxSlabRepository(queryExecutor);
