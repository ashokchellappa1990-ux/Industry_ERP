import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  TransportCompany,
  TransportCompanyListItem,
  TransportCompanyListQuery,
  TransportCompanyListResult,
  TransportCompanyStatus,
  TransportCompanySummaryCounts,
} from '../../models/transport-company.model';
import type { CreateTransportCompanyInput, UpdateTransportCompanyInput } from '../../types/transport-company.types';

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

export interface TransportCompanyRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  list(userId: string, query: TransportCompanyListQuery): Promise<TransportCompanyListResult>;
  summaryCounts(userId: string): Promise<TransportCompanySummaryCounts>;
  // supplierId is the id of the linked supplier row the service already created/resolved - not
  // part of CreateTransportCompanyInput, which only carries what the client actually submits.
  create(input: CreateTransportCompanyInput, supplierId: string, createdBy: string): Promise<TransportCompany>;
  update(transportCompanyId: string, input: UpdateTransportCompanyInput, updatedBy: string): Promise<TransportCompany>;
  updateStatus(transportCompanyId: string, status: TransportCompanyStatus, updatedBy: string): Promise<TransportCompany>;
  findById(transportCompanyId: string): Promise<TransportCompany | null>;
  findListItemById(transportCompanyId: string): Promise<TransportCompanyListItem | null>;
  findByIdForUser(transportCompanyId: string, userId: string): Promise<TransportCompany | null>;
}
