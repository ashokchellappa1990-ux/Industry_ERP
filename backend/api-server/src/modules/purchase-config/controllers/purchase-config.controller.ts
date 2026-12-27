import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { purchaseConfigService } from '../purchase-config.container';
import type { PurchaseConfigRequestQuery, UpdatePurchaseConfigRequestBody } from '../validators/purchase-config.validators';

export const getConfig = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as PurchaseConfigRequestQuery;

  const config = await purchaseConfigService.getConfig(query.organizationId, userId);

  sendSuccess(res, { config }, 'Purchase config retrieved successfully');
});

export const updateConfig = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdatePurchaseConfigRequestBody;

  const config = await purchaseConfigService.updateConfig(userId, body);

  sendSuccess(res, { config }, 'Purchase config updated successfully');
});
