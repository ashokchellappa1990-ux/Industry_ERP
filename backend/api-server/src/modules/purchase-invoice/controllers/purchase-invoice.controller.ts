import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { purchaseInvoiceService } from '../purchase-invoice.container';
import type {
  ByGrnRequestQuery,
  CancelPurchaseInvoiceRequestBody,
  PostPurchaseInvoiceRequestBody,
  PreviewPurchaseInvoiceRequestQuery,
} from '../validators/purchase-invoice.validators';

export const postPurchaseInvoice = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as PostPurchaseInvoiceRequestBody;

  const purchaseInvoice = await purchaseInvoiceService.postPurchaseInvoice(userId, body);

  sendSuccess(res, { purchaseInvoice }, 'Purchase invoice posted successfully', 201);
});

export const previewPurchaseInvoice = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as PreviewPurchaseInvoiceRequestQuery;

  const preview = await purchaseInvoiceService.previewPurchaseInvoicePosting(userId, { organizationId: query.organizationId, grnId: query.grnId });

  sendSuccess(res, { preview }, 'Purchase invoice preview generated successfully');
});

export const cancelPurchaseInvoice = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CancelPurchaseInvoiceRequestBody;

  const purchaseInvoice = await purchaseInvoiceService.cancelPurchaseInvoice(userId, req.params.purchaseInvoiceId, body);

  sendSuccess(res, { purchaseInvoice }, 'Purchase invoice cancelled successfully');
});

export const getPurchaseInvoiceByGrnId = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as ByGrnRequestQuery;

  const purchaseInvoice = await purchaseInvoiceService.getPurchaseInvoiceByGrnId(req.params.grnId, userId, query.organizationId);

  sendSuccess(res, { purchaseInvoice }, purchaseInvoice ? 'Purchase invoice retrieved successfully' : 'No purchase invoice found for this GRN', 200);
});
