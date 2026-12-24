import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { vehicleService } from '../vehicle.container';
import type {
  CreateVehicleRequestBody,
  UpdateVehicleRequestBody,
  UpdateVehicleStatusRequestBody,
  VehicleListRequestQuery,
} from '../validators/vehicle.validators';

export const listVehicles = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as VehicleListRequestQuery;

  const result = await vehicleService.listVehicles(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      ownerType: query.ownerType,
      transportCompanyId: query.transportCompanyId,
      vehicleStatus: query.vehicleStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Vehicles retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await vehicleService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Vehicle summary retrieved successfully');
});

export const createVehicle = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateVehicleRequestBody;

  const vehicle = await vehicleService.createVehicle(userId, body);

  sendSuccess(res, { vehicle }, 'Vehicle created successfully', 201);
});

export const updateVehicle = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateVehicleRequestBody;

  const vehicle = await vehicleService.updateVehicle(req.params.vehicleId, userId, body);

  sendSuccess(res, { vehicle }, 'Vehicle updated successfully');
});

export const updateVehicleStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateVehicleStatusRequestBody;

  const vehicle = await vehicleService.updateVehicleStatus(req.params.vehicleId, userId, body.vehicleStatus);

  sendSuccess(res, { vehicle }, 'Vehicle status updated successfully');
});

export const getVehicleForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const vehicle = await vehicleService.getVehicleForEdit(req.params.vehicleId, userId);

  sendSuccess(res, { vehicle }, vehicle ? 'Vehicle retrieved successfully' : 'Vehicle not found', vehicle ? 200 : 404);
});

export const getVehicleForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const vehicle = await vehicleService.getVehicleForView(req.params.vehicleId, userId);

  sendSuccess(res, { vehicle }, vehicle ? 'Vehicle retrieved successfully' : 'Vehicle not found', vehicle ? 200 : 404);
});
