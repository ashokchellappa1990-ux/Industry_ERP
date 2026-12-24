import type { ItemTaxSlab } from '../../models/item-tax-slab.model';
import type { CreateItemTaxSlabInput } from '../../types/item.types';

export interface ItemTaxSlabRepository {
  create(itemId: string, input: CreateItemTaxSlabInput, displayOrder: number): Promise<ItemTaxSlab>;
  findAllByItemId(itemId: string): Promise<ItemTaxSlab[]>;
  deleteAllByItemId(itemId: string): Promise<void>;
}
