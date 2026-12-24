import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { platformSettingsService } from '../platform.container';
import type { MastersQuery } from '../validators/platform.validators';

export const getCountries = asyncHandler(async (_req: Request, res: Response) => {
  const countries = await platformSettingsService.getCountries();
  sendSuccess(res, { countries }, 'Countries retrieved successfully');
});

export const getAppConfig = asyncHandler(async (_req: Request, res: Response) => {
  const appConfig = await platformSettingsService.getAppConfiguration();
  sendSuccess(res, appConfig, 'Application configuration retrieved successfully');
});

export const getMasters = asyncHandler(async (req: Request, res: Response) => {
  const { type, parentId, countryCode } = req.query as unknown as MastersQuery;

  const masters = await platformSettingsService.getMasters(type, parentId, countryCode);

  sendSuccess(res, { masters }, 'Master data retrieved successfully');
});
