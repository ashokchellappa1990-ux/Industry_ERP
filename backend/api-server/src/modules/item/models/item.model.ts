export type ItemStatus = 'active' | 'inactive';
export type ItemGstRateType = 'flat' | 'slab';

export interface Item {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  itemTypeId: string;
  itemCategoryId: string | null;
  baseUomId: string;
  itemCode: string;
  itemName: string;
  displayName: string | null;
  brandName: string | null;
  shortDescription: string | null;
  hsnCode: string | null;
  gstRateType: ItemGstRateType;
  gstRatePercent: string | null;
  isStockItem: boolean;
  reorderLevel: string | null;
  minimumStockLevel: string | null;
  maximumStockLevel: string | null;
  standardPurchaseRate: string | null;
  standardSalesRate: string | null;
  currencyCode: string | null;
  imageFileName: string | null;
  imageMimeType: string | null;
  imageSizeBytes: number | null;
  itemStatus: ItemStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** An item row for the item list page, with master names resolved for display. */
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
  createdAt: Date;
}

export interface ItemListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  itemTypeId?: string;
  itemCategoryId?: string;
  /** 'organization' = org-wide items only (branchId IS NULL); 'branch' = branch-scoped items only. */
  itemScope?: 'organization' | 'branch';
  itemStatus?: ItemStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const ITEM_LIST_SORTABLE_COLUMNS = {
  itemCode: 'i.item_code',
  itemName: 'i.item_name',
  organizationName: 'o.organization_name',
  itemTypeName: 'it.master_name',
  itemCategoryName: 'ic.category_name',
  itemStatus: 'i.item_status',
  createdAt: 'i.created_at',
} as const;

export type ItemListSortColumn = keyof typeof ITEM_LIST_SORTABLE_COLUMNS;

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
