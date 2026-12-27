export type SupplierPpConfigStatus = 'active' | 'inactive';

/** A Supplier PP Config row, with supplier/item names resolved for display. */
export interface SupplierPpConfigListItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  supplierId: string;
  supplierName: string;
  itemId: string;
  itemName: string;
  ppRate: string;
  effectiveFrom: string;
  configStatus: SupplierPpConfigStatus;
  createdAt: string;
}

export interface SupplierPpConfigListResult {
  items: SupplierPpConfigListItem[];
  totalCount: number;
}

export interface CreateSupplierPpConfigRequest {
  organizationId: string;
  supplierId: string;
  itemId: string;
  ppRate: number;
  effectiveFrom: string;
}

export interface UpdateSupplierPpConfigRequest extends CreateSupplierPpConfigRequest {
  configStatus?: SupplierPpConfigStatus;
}

/** The single applicable PP rate for a supplier+item as of a given date, or null if none exists. */
export interface ApplicablePpRate {
  ppRate: string;
  effectiveFrom: string;
}
