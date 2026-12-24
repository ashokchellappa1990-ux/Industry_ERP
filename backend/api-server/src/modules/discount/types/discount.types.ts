import type { DiscountScope, DiscountStatus, DiscountValueType } from '../models/discount.model';

export interface CreateDiscountInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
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

export interface UpdateDiscountInput extends CreateDiscountInput {
  discountStatus?: DiscountStatus;
}

/** Fully name-resolved discount detail for read-only viewing. */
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
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Discount form. */
export interface DiscountEditDetail extends CreateDiscountInput {
  id: string;
  discountStatus: DiscountStatus;
}
