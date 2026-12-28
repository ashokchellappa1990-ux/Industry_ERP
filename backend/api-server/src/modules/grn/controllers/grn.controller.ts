import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { grnService } from '../grn.container';
import type { GrnListQuery } from '../models/grn.model';
import type {
  CreateGrnRequestBody,
  GrnEligibleGateEntryRequestQuery,
  GrnListRequestQuery,
  GrnStatusActionRequestBody,
  UpdateGrnRequestBody,
} from '../validators/grn.validators';

function toListQuery(query: GrnListRequestQuery): GrnListQuery {
  return {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      supplierId: query.supplierId,
      supplierName: query.supplierName,
      sourceType: query.sourceType,
      grnStatus: query.grnStatus,
      paymentStatus: query.paymentStatus,
      purchaseInvoiceStatus: query.purchaseInvoiceStatus,
      grnDateFrom: query.grnDateFrom,
      grnDateTo: query.grnDateTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export const listGrns = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as GrnListRequestQuery;

  const result = await grnService.listGrns(userId, toListQuery(query));

  sendSuccess(res, result, 'Goods receipt notes retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const counts = await grnService.getSummaryCounts(userId);

  sendSuccess(res, counts, 'Goods receipt note summary counts retrieved successfully');
});

export const listEligibleGateEntries = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as GrnEligibleGateEntryRequestQuery;

  const result = await grnService.listEligibleGateEntries(
    userId,
    query.search ?? null,
    query.supplierName ?? null,
    query.sortColumn,
    query.sortDirection,
    query.page,
    query.pageSize,
  );

  sendSuccess(res, result, 'Eligible gate entries retrieved successfully');
});

export const createGrn = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateGrnRequestBody;

  const grn = await grnService.createGrn(userId, body);

  sendSuccess(res, { grn }, 'Goods receipt note created successfully', 201);
});

export const updateGrn = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateGrnRequestBody;

  const grn = await grnService.updateGrn(req.params.grnId, userId, body);

  sendSuccess(res, { grn }, 'Goods receipt note updated successfully');
});

export const transitionGrnStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as GrnStatusActionRequestBody;

  const grn = await grnService.transitionStatus(req.params.grnId, userId, body.action, body.remarks);

  sendSuccess(res, { grn }, 'Goods receipt note status updated successfully');
});

export const getGrnForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const grn = await grnService.getGrnForEdit(req.params.grnId, userId);

  sendSuccess(res, { grn }, grn ? 'Goods receipt note retrieved successfully' : 'Goods receipt note not found', grn ? 200 : 404);
});

export const getGrnForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const grn = await grnService.getGrnForView(req.params.grnId, userId);

  sendSuccess(res, { grn }, grn ? 'Goods receipt note retrieved successfully' : 'Goods receipt note not found', grn ? 200 : 404);
});
