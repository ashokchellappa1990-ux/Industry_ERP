export type DiscountStatus = 'active' | 'inactive';
export type DiscountScope = 'general' | 'customer' | 'item' | 'customer_item';
export type DiscountValueType = 'percentage' | 'flat_amount';

export interface Discount {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  discountScope: DiscountScope;
  customerId: string | null;
  itemId: string | null;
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
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A discount row for the discount list page, with master/party names resolved for display. */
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
  createdAt: Date;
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

export const DISCOUNT_LIST_SORTABLE_COLUMNS = {
  discountCode: 'd.discount_code',
  discountName: 'd.discount_name',
  organizationName: 'o.organization_name',
  discountScope: 'd.discount_scope',
  effectiveFrom: 'd.effective_from',
  discountStatus: 'd.discount_status',
  createdAt: 'd.created_at',
} as const;

export type DiscountListSortColumn = keyof typeof DISCOUNT_LIST_SORTABLE_COLUMNS;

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
