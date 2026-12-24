import { platformSettingsService } from '../platform/platform.container';
import { itemCategoryRepository } from './repositories/implementations/postgres-item-category.repository';
import { itemTaxSlabRepository } from './repositories/implementations/postgres-item-tax-slab.repository';
import { itemRepository } from './repositories/implementations/postgres-item.repository';
import { ItemCategoryService } from './services/item-category.service';
import { ItemImageService } from './services/item-image.service';
import { ItemService } from './services/item.service';

export const itemImageService = new ItemImageService(itemRepository);
export const itemService = new ItemService(itemRepository, itemCategoryRepository, itemTaxSlabRepository, platformSettingsService, itemImageService);
export const itemCategoryService = new ItemCategoryService(itemCategoryRepository, itemRepository);
