import type { CreateSupplierAddressInput, CreateSupplierContactInput, SupplierAddressView, SupplierContactView } from '../../supplier/types/supplier.types';
import type { TransportCompanyStatus } from '../models/transport-company.model';

export interface CreateTransportCompanyInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  transportCompanyCode: string;
  transportCompanyName: string;
  /** Captured as a single GSTIN here, but stored as a tax_registrations row (tax type IN-GST) on
   * the linked supplier - the same shared table every other module's GSTIN lives in. */
  gstin?: string;
  addresses: CreateSupplierAddressInput[];
  contacts: CreateSupplierContactInput[];
  remarks?: string;
}

export interface UpdateTransportCompanyInput extends CreateTransportCompanyInput {
  transportCompanyStatus?: TransportCompanyStatus;
}

/** Fully name-resolved transport company detail for read-only viewing. */
export interface TransportCompanyViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  transportCompanyCode: string;
  transportCompanyName: string;
  gstin: string | null;
  addresses: SupplierAddressView[];
  contacts: SupplierContactView[];
  transportCompanyStatus: TransportCompanyStatus;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Transport Company form. */
export interface TransportCompanyEditDetail extends CreateTransportCompanyInput {
  id: string;
  transportCompanyStatus: TransportCompanyStatus;
}
