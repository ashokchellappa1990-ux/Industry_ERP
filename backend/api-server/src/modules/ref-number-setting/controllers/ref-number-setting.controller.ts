import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { refNumberSettingService } from '../ref-number-setting.container';
import type { RefNumberSettingListRequestQuery, UpdateRefNumberSettingRequestBody } from '../validators/ref-number-setting.validators';

export const listSettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as RefNumberSettingListRequestQuery;

  const settings = await refNumberSettingService.listSettings(query.organizationId, userId);

  sendSuccess(res, { settings }, 'Reference number settings retrieved successfully');
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateRefNumberSettingRequestBody;

  const setting = await refNumberSettingService.updateSettings(req.params.id, userId, body);

  sendSuccess(res, { setting }, 'Reference number setting updated successfully');
});
