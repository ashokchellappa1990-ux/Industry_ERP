import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { supplierService } from '../supplier.container';
import type { CreateSupplierRequestBody, SupplierListRequestQuery, UpdateSupplierRequestBody, UpdateSupplierStatusRequestBody } from '../validators/supplier.validators';

export const listSuppliers = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as SupplierListRequestQuery;

  const result = await supplierService.listSuppliers(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      supplierTypeId: query.supplierTypeId,
      excludeTransportLinked: query.excludeTransportLinked,
      countryCode: query.countryCode,
      stateId: query.stateId,
      supplierScope: query.supplierScope,
      supplierStatus: query.supplierStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Suppliers retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await supplierService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Supplier summary retrieved successfully');
});

export const createSupplier = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateSupplierRequestBody;

  const { item: supplier, warnings } = await supplierService.createSupplier(userId, body);

  sendSuccess(res, { supplier }, 'Supplier created successfully', 201, warnings.length > 0 ? { warnings } : null);
});

export const updateSupplier = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateSupplierRequestBody;

  const { item: supplier, warnings } = await supplierService.updateSupplier(req.params.supplierId, userId, body);

  sendSuccess(res, { supplier }, 'Supplier updated successfully', 200, warnings.length > 0 ? { warnings } : null);
});

export const updateSupplierStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateSupplierStatusRequestBody;

  const supplier = await supplierService.updateSupplierStatus(req.params.supplierId, userId, body.supplierStatus);

  sendSuccess(res, { supplier }, 'Supplier status updated successfully');
});

export const getSupplierForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const supplier = await supplierService.getSupplierForEdit(req.params.supplierId, userId);

  sendSuccess(res, { supplier }, supplier ? 'Supplier retrieved successfully' : 'Supplier not found', supplier ? 200 : 404);
});

export const getSupplierForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const supplier = await supplierService.getSupplierForView(req.params.supplierId, userId);

  sendSuccess(res, { supplier }, supplier ? 'Supplier retrieved successfully' : 'Supplier not found', supplier ? 200 : 404);
});
