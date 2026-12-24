import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { Customer, CustomerListItem, CustomerListQuery, CustomerListResult, CustomerSummaryCounts } from '../../models/customer.model';
import type { CreateCustomerInput, UpdateCustomerInput } from '../../types/customer.types';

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

export interface CustomerRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  list(userId: string, query: CustomerListQuery): Promise<CustomerListResult>;
  summaryCounts(userId: string): Promise<CustomerSummaryCounts>;
  create(input: CreateCustomerInput, createdBy: string): Promise<Customer>;
  update(customerId: string, input: UpdateCustomerInput, updatedBy: string): Promise<Customer>;
  updateStatus(customerId: string, status: 'active' | 'inactive', updatedBy: string): Promise<Customer>;
  findById(customerId: string): Promise<Customer | null>;
  findListItemById(customerId: string): Promise<CustomerListItem | null>;
  findByIdForUser(customerId: string, userId: string): Promise<Customer | null>;
}
