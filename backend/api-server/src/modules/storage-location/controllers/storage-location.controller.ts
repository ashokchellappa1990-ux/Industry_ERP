import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { storageLocationService } from '../storage-location.container';
import type {
  CreateStorageLocationRequestBody,
  StorageLocationListRequestQuery,
  UpdateStorageLocationRequestBody,
  UpdateStorageLocationStatusRequestBody,
} from '../validators/storage-location.validators';

export const listStorageLocations = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as StorageLocationListRequestQuery;

  const result = await storageLocationService.listStorageLocations(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      warehouseId: query.warehouseId,
      storageLocationTypeId: query.storageLocationTypeId,
      storageStructure: query.storageStructure,
      storageLocationStatus: query.storageLocationStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Storage Locations retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await storageLocationService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Storage Location summary retrieved successfully');
});

export const listStorageLocationsByBranch = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const storageLocations = await storageLocationService.listActiveByBranch(req.params.branchId, userId);

  sendSuccess(res, { storageLocations }, 'Storage Locations retrieved successfully');
});

export const listStorageLocationsByWarehouse = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const storageLocations = await storageLocationService.listActiveByWarehouse(req.params.warehouseId, userId);

  sendSuccess(res, { storageLocations }, 'Storage Locations retrieved successfully');
});

export const createStorageLocation = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateStorageLocationRequestBody;

  const storageLocation = await storageLocationService.createStorageLocation(userId, body);

  sendSuccess(res, { storageLocation }, 'Storage Location created successfully', 201);
});

export const updateStorageLocation = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateStorageLocationRequestBody;

  const storageLocation = await storageLocationService.updateStorageLocation(req.params.storageLocationId, userId, body);

  sendSuccess(res, { storageLocation }, 'Storage Location updated successfully');
});

export const updateStorageLocationStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateStorageLocationStatusRequestBody;

  const storageLocation = await storageLocationService.updateStorageLocationStatus(req.params.storageLocationId, userId, body.storageLocationStatus);

  sendSuccess(res, { storageLocation }, 'Storage Location status updated successfully');
});

export const getStorageLocationForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const storageLocation = await storageLocationService.getStorageLocationForEdit(req.params.storageLocationId, userId);

  sendSuccess(res, { storageLocation }, storageLocation ? 'Storage Location retrieved successfully' : 'Storage Location not found', storageLocation ? 200 : 404);
});

export const getStorageLocationForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const storageLocation = await storageLocationService.getStorageLocationForView(req.params.storageLocationId, userId);

  sendSuccess(res, { storageLocation }, storageLocation ? 'Storage Location retrieved successfully' : 'Storage Location not found', storageLocation ? 200 : 404);
});
