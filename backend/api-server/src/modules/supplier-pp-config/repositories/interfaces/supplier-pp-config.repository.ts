import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  ApplicablePpRate,
  SupplierPpConfig,
  SupplierPpConfigListItem,
  SupplierPpConfigListQuery,
  SupplierPpConfigListResult,
  SupplierPpConfigStatus,
} from '../../models/supplier-pp-config.model';
import type { CreateSupplierPpConfigInput, UpdateSupplierPpConfigInput } from '../../types/supplier-pp-config.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface ReferencedSupplier {
  id: string;
  organizationId: string;
  supplierName: string;
  supplierStatus: 'active' | 'inactive';
}

export interface ReferencedItem {
  id: string;
  organizationId: string;
  itemName: string;
  itemStatus: 'active' | 'inactive';
}

export interface SupplierPpConfigRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findSupplierById(supplierId: string): Promise<ReferencedSupplier | null>;
  findItemById(itemId: string): Promise<ReferencedItem | null>;
  list(userId: string, query: SupplierPpConfigListQuery): Promise<SupplierPpConfigListResult>;
  create(input: CreateSupplierPpConfigInput, createdBy: string): Promise<SupplierPpConfig>;
  update(configId: string, input: UpdateSupplierPpConfigInput, updatedBy: string): Promise<SupplierPpConfig>;
  updateStatus(configId: string, status: SupplierPpConfigStatus, updatedBy: string): Promise<SupplierPpConfig>;
  findById(configId: string): Promise<SupplierPpConfig | null>;
  findListItemById(configId: string): Promise<SupplierPpConfigListItem | null>;
  findByIdForUser(configId: string, userId: string): Promise<SupplierPpConfig | null>;
  findApplicableRate(organizationId: string, supplierId: string, itemId: string, asOfDate: string): Promise<ApplicablePpRate | null>;
}
