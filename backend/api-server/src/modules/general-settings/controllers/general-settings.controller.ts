import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { generalSettingsService } from '../general-settings.container';
import type { GeneralSettingsRequestQuery, UpdateGeneralSettingsRequestBody } from '../validators/general-settings.validators';

export const getSettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as GeneralSettingsRequestQuery;

  const settings = await generalSettingsService.getSettings(query.organizationId, userId);

  sendSuccess(res, { settings }, 'General settings retrieved successfully');
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateGeneralSettingsRequestBody;

  const settings = await generalSettingsService.updateSettings(userId, body);

  sendSuccess(res, { settings }, 'General settings updated successfully');
});
