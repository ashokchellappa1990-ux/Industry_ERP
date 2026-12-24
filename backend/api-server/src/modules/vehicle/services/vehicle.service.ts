import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { VehicleListItem, VehicleListQuery, VehicleListResult, VehicleStatus, VehicleSummaryCounts } from '../models/vehicle.model';
import type { AccessibleBranch, VehicleRepository } from '../repositories/interfaces/vehicle.repository';
import type { CreateVehicleInput, UpdateVehicleInput, VehicleEditDetail, VehicleViewDetail } from '../types/vehicle.types';

const MASTER_TYPES = {
  VEHICLE_TYPE: 'VEHICLE_TYPE',
  BODY_TYPE: 'BODY_TYPE',
  FUEL_TYPE: 'FUEL_TYPE',
};

export class VehicleService {
  constructor(
    private readonly vehicleRepository: VehicleRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listVehicles(userId: string, query: VehicleListQuery): Promise<VehicleListResult> {
    await this.requireAnyViewPermission(userId);
    return this.vehicleRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<VehicleSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.vehicleRepository.summaryCounts(userId);
  }

  async createVehicle(userId: string, input: CreateVehicleInput): Promise<VehicleListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    try {
      const vehicle = await this.vehicleRepository.create(input, userId);
      const created = await this.vehicleRepository.findListItemById(vehicle.id);
      if (!created) {
        throw new Error('Vehicle was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateVehicle(vehicleId: string, userId: string, input: UpdateVehicleInput): Promise<VehicleListItem> {
    const existing = await this.vehicleRepository.findByIdForUser(vehicleId, userId);
    if (!existing) {
      throw new NotFoundError('Vehicle not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    if (input.branchId) {
      await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    }
    await this.validateInput(input);

    const resolvedStatus: VehicleStatus = input.vehicleStatus ?? existing.vehicleStatus;
    if (resolvedStatus === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'vehicleStatus', message: 'The parent organization is inactive and cannot have an active vehicle' }]);
    }

    try {
      await this.vehicleRepository.update(vehicleId, { ...input, vehicleStatus: resolvedStatus }, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.vehicleRepository.findListItemById(vehicleId);
    if (!updated) {
      throw new Error('Vehicle was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateVehicleStatus(vehicleId: string, userId: string, status: VehicleStatus): Promise<VehicleListItem> {
    const existing = await this.vehicleRepository.findByIdForUser(vehicleId, userId);
    if (!existing) {
      throw new NotFoundError('Vehicle not found');
    }

    const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'STATUS_TOGGLE');
    if (status === 'active' && organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field: 'vehicleStatus', message: 'The parent organization is inactive and cannot have an active vehicle' }]);
    }

    try {
      await this.vehicleRepository.updateStatus(vehicleId, status, userId);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }

    const updated = await this.vehicleRepository.findListItemById(vehicleId);
    if (!updated) {
      throw new Error('Vehicle status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getVehicleForEdit(vehicleId: string, userId: string): Promise<VehicleEditDetail | null> {
    const vehicle = await this.vehicleRepository.findByIdForUser(vehicleId, userId);
    if (!vehicle) return null;
    await this.requirePermission(userId, vehicle.organizationId, 'VIEW');

    return {
      id: vehicle.id,
      organizationId: vehicle.organizationId,
      branchId: vehicle.branchId ?? undefined,
      ownerType: vehicle.ownerType,
      vehicleNo: vehicle.vehicleNo,
      vehicleTypeId: vehicle.vehicleTypeId ?? undefined,
      vehicleCategory: vehicle.vehicleCategory ?? undefined,
      make: vehicle.make ?? undefined,
      model: vehicle.model ?? undefined,
      manufacturingYear: vehicle.manufacturingYear ?? undefined,
      registrationDate: vehicle.registrationDate ?? undefined,
      capacity: Number(vehicle.capacity),
      capacityUnit: vehicle.capacityUnit ?? undefined,
      numberOfAxles: vehicle.numberOfAxles ?? undefined,
      bodyTypeId: vehicle.bodyTypeId ?? undefined,
      fuelTypeId: vehicle.fuelTypeId ?? undefined,
      engineNumber: vehicle.engineNumber ?? undefined,
      chassisNumber: vehicle.chassisNumber ?? undefined,
      colour: vehicle.colour ?? undefined,
      transportCompanyId: vehicle.transportCompanyId ?? undefined,
      contractReference: vehicle.contractReference ?? undefined,
      effectiveFrom: vehicle.effectiveFrom ?? undefined,
      effectiveTo: vehicle.effectiveTo ?? undefined,
      rfidTagNo: vehicle.rfidTagNo ?? undefined,
      gpsDeviceId: vehicle.gpsDeviceId ?? undefined,
      fastagId: vehicle.fastagId ?? undefined,
      registrationNo: vehicle.registrationNo ?? undefined,
      registrationValidUpto: vehicle.registrationValidUpto ?? undefined,
      insuranceNo: vehicle.insuranceNo ?? undefined,
      insuranceValidUpto: vehicle.insuranceValidUpto ?? undefined,
      fitnessNo: vehicle.fitnessNo ?? undefined,
      fitnessValidUpto: vehicle.fitnessValidUpto ?? undefined,
      pollutionNo: vehicle.pollutionNo ?? undefined,
      pollutionValidUpto: vehicle.pollutionValidUpto ?? undefined,
      permitNo: vehicle.permitNo ?? undefined,
      permitValidUpto: vehicle.permitValidUpto ?? undefined,
      remarks: vehicle.remarks ?? undefined,
      vehicleStatus: vehicle.vehicleStatus,
    };
  }

  async getVehicleForView(vehicleId: string, userId: string): Promise<VehicleViewDetail | null> {
    const vehicle = await this.vehicleRepository.findByIdForUser(vehicleId, userId);
    if (!vehicle) return null;

    const organization = await this.requireAccessibleOrganization(vehicle.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = vehicle.branchId ? await this.vehicleRepository.findBranchById(vehicle.branchId) : null;
    const transportCompany = vehicle.transportCompanyId ? await this.vehicleRepository.findTransportCompanyById(vehicle.transportCompanyId) : null;

    const [vehicleTypeName, bodyTypeName, fuelTypeName] = await Promise.all([
      this.resolveMasterName(vehicle.vehicleTypeId, MASTER_TYPES.VEHICLE_TYPE),
      this.resolveMasterName(vehicle.bodyTypeId, MASTER_TYPES.BODY_TYPE),
      this.resolveMasterName(vehicle.fuelTypeId, MASTER_TYPES.FUEL_TYPE),
    ]);

    return {
      id: vehicle.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch ? branch.branchName : null,
      ownerType: vehicle.ownerType,
      vehicleNo: vehicle.vehicleNo,
      vehicleTypeName,
      vehicleCategory: vehicle.vehicleCategory,
      make: vehicle.make,
      model: vehicle.model,
      manufacturingYear: vehicle.manufacturingYear,
      registrationDate: vehicle.registrationDate,
      vehicleStatus: vehicle.vehicleStatus,
      capacity: vehicle.capacity,
      capacityUnit: vehicle.capacityUnit,
      numberOfAxles: vehicle.numberOfAxles,
      bodyTypeName,
      fuelTypeName,
      engineNumber: vehicle.engineNumber,
      chassisNumber: vehicle.chassisNumber,
      colour: vehicle.colour,
      transportCompanyName: transportCompany ? transportCompany.transportCompanyName : null,
      contractReference: vehicle.contractReference,
      effectiveFrom: vehicle.effectiveFrom,
      effectiveTo: vehicle.effectiveTo,
      rfidTagNo: vehicle.rfidTagNo,
      gpsDeviceId: vehicle.gpsDeviceId,
      fastagId: vehicle.fastagId,
      registrationNo: vehicle.registrationNo,
      registrationValidUpto: vehicle.registrationValidUpto,
      insuranceNo: vehicle.insuranceNo,
      insuranceValidUpto: vehicle.insuranceValidUpto,
      fitnessNo: vehicle.fitnessNo,
      fitnessValidUpto: vehicle.fitnessValidUpto,
      pollutionNo: vehicle.pollutionNo,
      pollutionValidUpto: vehicle.pollutionValidUpto,
      permitNo: vehicle.permitNo,
      permitValidUpto: vehicle.permitValidUpto,
      remarks: vehicle.remarks,
      createdAt: vehicle.createdAt,
      updatedAt: vehicle.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'VEHICLE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'VEHICLE', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.vehicleRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new vehicles' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.vehicleRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
    return branch;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;

    if (error.constraint === 'uq_vehicles_tenant_vehicle_no') {
      throw new ConflictError('Vehicle No already exists under this tenant', [{ field: 'vehicleNo', message: 'Vehicle No already exists under this tenant' }]);
    }
  }

  private async validateInput(input: CreateVehicleInput): Promise<void> {
    if (input.vehicleTypeId) {
      await this.platformSettingsService.requireMasterById(input.vehicleTypeId, MASTER_TYPES.VEHICLE_TYPE, 'vehicleTypeId');
    }
    if (input.bodyTypeId) {
      await this.platformSettingsService.requireMasterById(input.bodyTypeId, MASTER_TYPES.BODY_TYPE, 'bodyTypeId');
    }
    if (input.fuelTypeId) {
      await this.platformSettingsService.requireMasterById(input.fuelTypeId, MASTER_TYPES.FUEL_TYPE, 'fuelTypeId');
    }
    if (input.transportCompanyId) {
      const transportCompany = await this.vehicleRepository.findTransportCompanyById(input.transportCompanyId);
      if (!transportCompany || transportCompany.organizationId !== input.organizationId) {
        throw new ValidationError([{ field: 'transportCompanyId', message: 'Selected transport company does not belong to the selected organization' }]);
      }
    }
  }

  private async resolveMasterName(id: string | null, masterType: string): Promise<string | null> {
    if (!id) return null;
    try {
      const master = await this.platformSettingsService.requireMasterById(id, masterType, 'id');
      return master.masterName;
    } catch {
      return null;
    }
  }
}
