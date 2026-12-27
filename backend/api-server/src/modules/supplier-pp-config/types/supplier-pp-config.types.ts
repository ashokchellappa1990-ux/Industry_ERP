import type { SupplierPpConfigStatus } from '../models/supplier-pp-config.model';

export interface CreateSupplierPpConfigInput {
  organizationId: string;
  supplierId: string;
  itemId: string;
  ppRate: number;
  effectiveFrom: string;
}

export interface UpdateSupplierPpConfigInput extends CreateSupplierPpConfigInput {
  configStatus?: SupplierPpConfigStatus;
}

/** Full editable detail for pre-filling the Supplier PP Config add/edit form. */
export interface SupplierPpConfigEditDetail extends CreateSupplierPpConfigInput {
  id: string;
  configStatus: SupplierPpConfigStatus;
}
