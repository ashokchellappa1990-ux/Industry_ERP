import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { warehouseService } from '../warehouse.container';
import type { CreateWarehouseRequestBody, UpdateWarehouseRequestBody, UpdateWarehouseStatusRequestBody, WarehouseListRequestQuery } from '../validators/warehouse.validators';

export const listWarehouses = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as WarehouseListRequestQuery;

  const result = await warehouseService.listWarehouses(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      warehouseTypeId: query.warehouseTypeId,
      warehouseStatus: query.warehouseStatus,
      isDefault: query.isDefault,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Warehouses retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await warehouseService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Warehouse summary retrieved successfully');
});

export const listWarehousesByBranch = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const warehouses = await warehouseService.listActiveByBranch(req.params.branchId, userId);

  sendSuccess(res, { warehouses }, 'Warehouses retrieved successfully');
});

export const createWarehouse = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateWarehouseRequestBody;

  const warehouse = await warehouseService.createWarehouse(userId, body);

  sendSuccess(res, { warehouse }, 'Warehouse created successfully', 201);
});

export const updateWarehouse = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateWarehouseRequestBody;

  const warehouse = await warehouseService.updateWarehouse(req.params.warehouseId, userId, body);

  sendSuccess(res, { warehouse }, 'Warehouse updated successfully');
});

export const updateWarehouseStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateWarehouseStatusRequestBody;

  const warehouse = await warehouseService.updateWarehouseStatus(req.params.warehouseId, userId, body.warehouseStatus);

  sendSuccess(res, { warehouse }, 'Warehouse status updated successfully');
});

export const getWarehouseForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const warehouse = await warehouseService.getWarehouseForEdit(req.params.warehouseId, userId);

  sendSuccess(res, { warehouse }, warehouse ? 'Warehouse retrieved successfully' : 'Warehouse not found', warehouse ? 200 : 404);
});

export const getWarehouseForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const warehouse = await warehouseService.getWarehouseForView(req.params.warehouseId, userId);

  sendSuccess(res, { warehouse }, warehouse ? 'Warehouse retrieved successfully' : 'Warehouse not found', warehouse ? 200 : 404);
});
