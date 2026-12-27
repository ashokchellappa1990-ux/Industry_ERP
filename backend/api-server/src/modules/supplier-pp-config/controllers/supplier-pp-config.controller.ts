import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { supplierPpConfigService } from '../supplier-pp-config.container';
import type {
  ApplicableRateRequestQuery,
  CreateSupplierPpConfigRequestBody,
  SupplierPpConfigListRequestQuery,
  UpdateSupplierPpConfigRequestBody,
  UpdateSupplierPpConfigStatusRequestBody,
} from '../validators/supplier-pp-config.validators';

export const listSupplierPpConfigs = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as SupplierPpConfigListRequestQuery;

  const result = await supplierPpConfigService.listConfigs(userId, {
    filters: {
      organizationId: query.organizationId,
      supplierId: query.supplierId,
      itemId: query.itemId,
      configStatus: query.configStatus,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Supplier PP Configs retrieved successfully');
});

export const createSupplierPpConfig = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateSupplierPpConfigRequestBody;

  const config = await supplierPpConfigService.createConfig(userId, body);

  sendSuccess(res, { config }, 'Supplier PP Config created successfully', 201);
});

export const updateSupplierPpConfig = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateSupplierPpConfigRequestBody;

  const config = await supplierPpConfigService.updateConfig(req.params.configId, userId, body);

  sendSuccess(res, { config }, 'Supplier PP Config updated successfully');
});

export const updateSupplierPpConfigStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateSupplierPpConfigStatusRequestBody;

  const config = await supplierPpConfigService.updateConfigStatus(req.params.configId, userId, body.configStatus);

  sendSuccess(res, { config }, 'Supplier PP Config status updated successfully');
});

export const getApplicableRate = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as ApplicableRateRequestQuery;

  const rate = await supplierPpConfigService.getApplicableRate(userId, query.organizationId, query.supplierId, query.itemId, query.asOfDate);

  sendSuccess(res, { rate }, 'Applicable PP rate retrieved successfully');
});
