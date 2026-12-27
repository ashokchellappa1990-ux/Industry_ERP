export type ItemStatus = 'active' | 'inactive';
export type ItemGstRateType = 'flat' | 'slab';

/** One tier of a slab-based GST rate: a minimum value, an optional maximum value (omitted = "and
 * above", meant for the topmost tier), and the GST percent applicable to that value range. */
export interface ItemTaxSlabRequest {
  minValue: number;
  maxValue?: number;
  gstPercent: number;
}

export interface CreateItemRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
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
  /** Only meaningful when gstRateType is 'slab'; one entry per tax slab tier. */
  taxSlabs: ItemTaxSlabRequest[];
  isStockItem: boolean;
  reorderLevel?: number;
  minimumStockLevel?: number;
  maximumStockLevel?: number;
  standardPurchaseRate?: number;
  standardSalesRate?: number;
  currencyCode?: string;
  remarks?: string;
}

export interface UpdateItemRequest extends CreateItemRequest {
  itemStatus?: ItemStatus;
}

/** Full editable detail for the item setup form's edit mode. */
export interface ItemEditDetail extends CreateItemRequest {
  id: string;
  itemStatus: ItemStatus;
  hasImage: boolean;
}

/** A tax slab tier as shown on the read-only View page. */
export interface ItemTaxSlabView {
  id: string;
  minValue: string;
  maxValue: string | null;
  gstPercent: string;
}

/** Fully name-resolved, read-only item detail - everything the View page shows. */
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
  createdAt: string;
  updatedAt: string;
}

/** An item row for the item list page. */
export interface ItemListItem {
  id: string;
  itemCode: string;
  itemName: string;
  displayName: string | null;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  itemTypeName: string;
  itemCategoryName: string | null;
  baseUomName: string;
  isStockItem: boolean;
  itemStatus: ItemStatus;
  gstRatePercent: string | null;
  createdAt: string;
}

export interface ItemListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  itemTypeId?: string;
  itemCategoryId?: string;
  itemScope?: 'organization' | 'branch';
  itemStatus?: ItemStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type ItemListSortColumn = 'itemCode' | 'itemName' | 'organizationName' | 'itemTypeName' | 'itemCategoryName' | 'itemStatus' | 'createdAt';

export interface ItemListQuery {
  filters: ItemListFilters;
  sortColumn: ItemListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface ItemListResult {
  items: ItemListItem[];
  totalCount: number;
}

export interface ItemSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

/** A single node of an organization's item category/sub-category tree (flat list with parentCategoryId). */
export interface ItemCategory {
  id: string;
  organizationId: string;
  parentCategoryId: string | null;
  categoryName: string;
  categoryCode: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
}

export interface CreateItemCategoryRequest {
  organizationId: string;
  categoryName: string;
  parentCategoryId?: string;
}
