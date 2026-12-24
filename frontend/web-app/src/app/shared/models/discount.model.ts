export type DiscountStatus = 'active' | 'inactive';
export type DiscountScope = 'general' | 'customer' | 'item' | 'customer_item';
export type DiscountValueType = 'percentage' | 'flat_amount';

export interface CreateDiscountRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  discountScope: DiscountScope;
  /** Required when discountScope is 'customer' or 'customer_item', else must be omitted. */
  customerId?: string;
  /** Required when discountScope is 'item' or 'customer_item', else must be omitted. */
  itemId?: string;
  discountCode: string;
  discountName: string;
  description?: string;
  discountValueType: DiscountValueType;
  discountValue: number;
  /** Only meaningful (and required) when discountValueType is 'flat_amount'. */
  currencyCode?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  remarks?: string;
}

export interface UpdateDiscountRequest extends CreateDiscountRequest {
  discountStatus?: DiscountStatus;
}

/** Full editable detail for the discount setup form's edit mode. */
export interface DiscountEditDetail extends CreateDiscountRequest {
  id: string;
  discountStatus: DiscountStatus;
}

/** Fully name-resolved, read-only discount detail - everything the View page shows. */
export interface DiscountViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  discountScope: DiscountScope;
  customerName: string | null;
  itemName: string | null;
  discountCode: string;
  discountName: string;
  description: string | null;
  discountValueType: DiscountValueType;
  discountValue: string;
  currencyCode: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  discountStatus: DiscountStatus;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A discount row for the discount list page. */
export interface DiscountListItem {
  id: string;
  discountCode: string;
  discountName: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  discountScope: DiscountScope;
  customerId: string | null;
  customerName: string | null;
  itemId: string | null;
  itemName: string | null;
  discountValueType: DiscountValueType;
  discountValue: string;
  currencyCode: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  discountStatus: DiscountStatus;
  createdAt: string;
}

export interface DiscountListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  discountScope?: DiscountScope;
  customerId?: string;
  itemId?: string;
  discountStatus?: DiscountStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type DiscountListSortColumn = 'discountCode' | 'discountName' | 'organizationName' | 'discountScope' | 'effectiveFrom' | 'discountStatus' | 'createdAt';

export interface DiscountListQuery {
  filters: DiscountListFilters;
  sortColumn: DiscountListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface DiscountListResult {
  items: DiscountListItem[];
  totalCount: number;
}

export interface DiscountSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
