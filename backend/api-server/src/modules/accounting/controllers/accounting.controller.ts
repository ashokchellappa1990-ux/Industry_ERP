import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { accountingService } from '../accounting.container';
import type { ListChartOfAccountsRequestQuery } from '../validators/accounting.validators';

export const listChartOfAccounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as ListChartOfAccountsRequestQuery;

  const chartOfAccounts = await accountingService.listChartOfAccounts(userId, query.organizationId);

  sendSuccess(res, { chartOfAccounts }, 'Chart of accounts retrieved successfully');
});
