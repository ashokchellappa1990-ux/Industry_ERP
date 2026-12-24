import type { ItemGstRateType, ItemStatus } from '../models/item.model';

/** One tax slab tier submitted for an item whose gstRateType is 'slab'. */
export interface CreateItemTaxSlabInput {
  minValue: number;
  maxValue?: number;
  gstPercent: number;
}

export interface CreateItemInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  itemTypeId: string;
  itemCategoryId?: string;
  baseUomId: string;
  itemCode: string;
  itemName: string;
  displayName?: string;
  brandName?: string;
  shortDescription?: string;
  hsnCode?: string;
  gstRateType: ItemGstRateType;
  /** Only meaningful when gstRateType is 'flat' - slab rates live in taxSlabs instead. */
  gstRatePercent?: number;
  /** Only meaningful when gstRateType is 'slab'; one row per tax slab tier. */
  taxSlabs: CreateItemTaxSlabInput[];
  isStockItem: boolean;
  reorderLevel?: number;
  minimumStockLevel?: number;
  maximumStockLevel?: number;
  standardPurchaseRate?: number;
  standardSalesRate?: number;
  currencyCode?: string;
  remarks?: string;
}

export interface UpdateItemInput extends CreateItemInput {
  itemStatus?: ItemStatus;
}

/** A tax slab tier as shown on the read-only View page. */
export interface ItemTaxSlabView {
  id: string;
  minValue: string;
  maxValue: string | null;
  gstPercent: string;
}

/** Fully name-resolved item detail for read-only viewing. */
export interface ItemViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  itemTypeName: string;
  itemCategoryName: string | null;
  baseUomName: string;
  itemCode: string;
  itemName: string;
  displayName: string | null;
  brandName: string | null;
  shortDescription: string | null;
  hsnCode: string | null;
  gstRateType: ItemGstRateType;
  gstRatePercent: string | null;
  taxSlabs: ItemTaxSlabView[];
  isStockItem: boolean;
  reorderLevel: string | null;
  minimumStockLevel: string | null;
  maximumStockLevel: string | null;
  standardPurchaseRate: string | null;
  standardSalesRate: string | null;
  currencyCode: string | null;
  hasImage: boolean;
  itemStatus: ItemStatus;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Item form. */
export interface ItemEditDetail extends CreateItemInput {
  id: string;
  itemStatus: ItemStatus;
  hasImage: boolean;
}
