import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  Vehicle,
  VehicleListItem,
  VehicleListQuery,
  VehicleListResult,
  VehicleStatus,
  VehicleSummaryCounts,
} from '../../models/vehicle.model';
import type { CreateVehicleInput, UpdateVehicleInput } from '../../types/vehicle.types';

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

export interface ReferencedTransportCompany {
  id: string;
  organizationId: string;
  transportCompanyName: string;
  transportCompanyStatus: 'active' | 'inactive';
}

export interface VehicleRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  findTransportCompanyById(transportCompanyId: string): Promise<ReferencedTransportCompany | null>;
  list(userId: string, query: VehicleListQuery): Promise<VehicleListResult>;
  summaryCounts(userId: string): Promise<VehicleSummaryCounts>;
  create(input: CreateVehicleInput, createdBy: string): Promise<Vehicle>;
  update(vehicleId: string, input: UpdateVehicleInput, updatedBy: string): Promise<Vehicle>;
  updateStatus(vehicleId: string, status: VehicleStatus, updatedBy: string): Promise<Vehicle>;
  findById(vehicleId: string): Promise<Vehicle | null>;
  findListItemById(vehicleId: string): Promise<VehicleListItem | null>;
  findByIdForUser(vehicleId: string, userId: string): Promise<Vehicle | null>;
}
