import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { Supplier, SupplierListItem, SupplierListQuery, SupplierListResult, SupplierSummaryCounts } from '../../models/supplier.model';
import type { CreateSupplierInput, UpdateSupplierInput } from '../../types/supplier.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface AccessibleBranch {
  id: string;
  organizationId: string;
  branchName: string;
  branchStatus: 'active' | 'inactive';
}

export interface SupplierRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  list(userId: string, query: SupplierListQuery): Promise<SupplierListResult>;
  summaryCounts(userId: string): Promise<SupplierSummaryCounts>;
  create(input: CreateSupplierInput, createdBy: string): Promise<Supplier>;
  update(supplierId: string, input: UpdateSupplierInput, updatedBy: string): Promise<Supplier>;
  updateStatus(supplierId: string, status: 'active' | 'inactive', updatedBy: string): Promise<Supplier>;
  findById(supplierId: string): Promise<Supplier | null>;
  findListItemById(supplierId: string): Promise<SupplierListItem | null>;
  findByIdForUser(supplierId: string, userId: string): Promise<Supplier | null>;
}
