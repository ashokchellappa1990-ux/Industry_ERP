import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  VEHICLE_LIST_SORTABLE_COLUMNS,
  type Vehicle,
  type VehicleListItem,
  type VehicleListQuery,
  type VehicleListResult,
  type VehicleOwnerType,
  type VehicleStatus,
  type VehicleSummaryCounts,
} from '../../models/vehicle.model';
import { VehicleQueries } from '../../queries/vehicle.queries';
import type { CreateVehicleInput, UpdateVehicleInput } from '../../types/vehicle.types';
import type {
  AccessibleBranch,
  AccessibleOrganization,
  ReferencedTransportCompany,
  VehicleRepository,
} from '../interfaces/vehicle.repository';

interface VehicleRow {
  id: string;
  organization_id: string;
  tenant_id: string;
  branch_id: string | null;
  owner_type: VehicleOwnerType;
  vehicle_no: string;
  vehicle_type_id: string | null;
  vehicle_category: string | null;
  make: string | null;
  model: string | null;
  manufacturing_year: number | null;
  registration_date: string | null;
  vehicle_status: VehicleStatus;
  capacity: string;
  capacity_unit: string | null;
  number_of_axles: number | null;
  body_type_id: string | null;
  fuel_type_id: string | null;
  engine_number: string | null;
  chassis_number: string | null;
  colour: string | null;
  transport_company_id: string | null;
  contract_reference: string | null;
  effective_from: string | null;
  effective_to: string | null;
  rfid_tag_no: string | null;
  gps_device_id: string | null;
  fastag_id: string | null;
  registration_no: string | null;
  registration_valid_upto: string | null;
  insurance_no: string | null;
  insurance_valid_upto: string | null;
  fitness_no: string | null;
  fitness_valid_upto: string | null;
  pollution_no: string | null;
  pollution_valid_upto: string | null;
  permit_no: string | null;
  permit_valid_upto: string | null;
  remarks: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface VehicleListRow {
  id: string;
  vehicle_no: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  branch_id: string | null;
  branch_name: string | null;
  owner_type: VehicleOwnerType;
  vehicle_type_id: string | null;
  vehicle_type_name: string | null;
  capacity: string;
  capacity_unit: string | null;
  transport_company_id: string | null;
  transport_company_name: string | null;
  vehicle_status: VehicleStatus;
  created_at: Date;
}

function mapRowToVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    branchId: row.branch_id,
    ownerType: row.owner_type,
    vehicleNo: row.vehicle_no,
    vehicleTypeId: row.vehicle_type_id,
    vehicleCategory: row.vehicle_category,
    make: row.make,
    model: row.model,
    manufacturingYear: row.manufacturing_year,
    registrationDate: row.registration_date,
    vehicleStatus: row.vehicle_status,
    capacity: row.capacity,
    capacityUnit: row.capacity_unit,
    numberOfAxles: row.number_of_axles,
    bodyTypeId: row.body_type_id,
    fuelTypeId: row.fuel_type_id,
    engineNumber: row.engine_number,
    chassisNumber: row.chassis_number,
    colour: row.colour,
    transportCompanyId: row.transport_company_id,
    contractReference: row.contract_reference,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    rfidTagNo: row.rfid_tag_no,
    gpsDeviceId: row.gps_device_id,
    fastagId: row.fastag_id,
    registrationNo: row.registration_no,
    registrationValidUpto: row.registration_valid_upto,
    insuranceNo: row.insurance_no,
    insuranceValidUpto: row.insurance_valid_upto,
    fitnessNo: row.fitness_no,
    fitnessValidUpto: row.fitness_valid_upto,
    pollutionNo: row.pollution_no,
    pollutionValidUpto: row.pollution_valid_upto,
    permitNo: row.permit_no,
    permitValidUpto: row.permit_valid_upto,
    remarks: row.remarks,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: VehicleListRow): VehicleListItem {
  return {
    id: row.id,
    vehicleNo: row.vehicle_no,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    branchId: row.branch_id,
    branchName: row.branch_name,
    ownerType: row.owner_type,
    vehicleTypeId: row.vehicle_type_id,
    vehicleTypeName: row.vehicle_type_name,
    capacity: row.capacity,
    capacityUnit: row.capacity_unit,
    transportCompanyId: row.transport_company_id,
    transportCompanyName: row.transport_company_name,
    vehicleStatus: row.vehicle_status,
    createdAt: row.created_at,
  };
}

// Fixed param order shared by create()/update() - must match the $N ordering documented in
// vehicle.queries.ts's create/update statements.
function toWriteParams(input: CreateVehicleInput): unknown[] {
  return [
    input.branchId ?? null,
    input.ownerType,
    input.vehicleNo,
    input.vehicleTypeId ?? null,
    input.vehicleCategory ?? null,
    input.make ?? null,
    input.model ?? null,
    input.manufacturingYear ?? null,
    input.registrationDate ?? null,
    input.capacity ?? 0,
    input.capacityUnit ?? null,
    input.numberOfAxles ?? null,
    input.bodyTypeId ?? null,
    input.fuelTypeId ?? null,
    input.engineNumber ?? null,
    input.chassisNumber ?? null,
    input.colour ?? null,
    input.transportCompanyId ?? null,
    input.contractReference ?? null,
    input.effectiveFrom ?? null,
    input.effectiveTo ?? null,
    input.rfidTagNo ?? null,
    input.gpsDeviceId ?? null,
    input.fastagId ?? null,
    input.registrationNo ?? null,
    input.registrationValidUpto ?? null,
    input.insuranceNo ?? null,
    input.insuranceValidUpto ?? null,
    input.fitnessNo ?? null,
    input.fitnessValidUpto ?? null,
    input.pollutionNo ?? null,
    input.pollutionValidUpto ?? null,
    input.permitNo ?? null,
    input.permitValidUpto ?? null,
    input.remarks ?? null,
  ];
}

export class PostgresVehicleRepository implements VehicleRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      VehicleQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async findBranchById(branchId: string): Promise<AccessibleBranch | null> {
    const result = await this.db.query<{ id: string; organization_id: string; branch_name: string; branch_status: 'active' | 'inactive' }>(
      VehicleQueries.findBranchById,
      [branchId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, branchName: row.branch_name, branchStatus: row.branch_status };
  }

  async findTransportCompanyById(transportCompanyId: string): Promise<ReferencedTransportCompany | null> {
    const result = await this.db.query<{
      id: string;
      organization_id: string;
      transport_company_name: string;
      transport_company_status: 'active' | 'inactive';
    }>(VehicleQueries.findTransportCompanyById, [transportCompanyId]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, transportCompanyName: row.transport_company_name, transportCompanyStatus: row.transport_company_status };
  }

  async list(userId: string, query: VehicleListQuery): Promise<VehicleListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = VEHICLE_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.branchId ?? null,
      filters.ownerType ?? null,
      filters.transportCompanyId ?? null,
      filters.vehicleStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<VehicleListRow>(VehicleQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(VehicleQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<VehicleSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(VehicleQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async create(input: CreateVehicleInput, createdBy: string): Promise<Vehicle> {
    const result = await this.db.query<VehicleRow>(VehicleQueries.create, [input.organizationId, ...toWriteParams(input), createdBy]);
    return mapRowToVehicle(result.rows[0]);
  }

  async update(vehicleId: string, input: UpdateVehicleInput, updatedBy: string): Promise<Vehicle> {
    const result = await this.db.query<VehicleRow>(VehicleQueries.update, [
      vehicleId,
      ...toWriteParams(input),
      input.vehicleStatus ?? 'active',
      updatedBy,
    ]);
    return mapRowToVehicle(result.rows[0]);
  }

  async updateStatus(vehicleId: string, status: VehicleStatus, updatedBy: string): Promise<Vehicle> {
    const result = await this.db.query<VehicleRow>(VehicleQueries.updateStatus, [vehicleId, status, updatedBy]);
    return mapRowToVehicle(result.rows[0]);
  }

  async findById(vehicleId: string): Promise<Vehicle | null> {
    const result = await this.db.query<VehicleRow>(VehicleQueries.findById, [vehicleId]);
    return result.rows[0] ? mapRowToVehicle(result.rows[0]) : null;
  }

  async findListItemById(vehicleId: string): Promise<VehicleListItem | null> {
    const result = await this.db.query<VehicleListRow>(VehicleQueries.findListItemById, [vehicleId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(vehicleId: string, userId: string): Promise<Vehicle | null> {
    const result = await this.db.query<VehicleRow>(VehicleQueries.findByIdForUser, [vehicleId, userId]);
    return result.rows[0] ? mapRowToVehicle(result.rows[0]) : null;
  }
}

export const vehicleRepository: VehicleRepository = new PostgresVehicleRepository(queryExecutor);
