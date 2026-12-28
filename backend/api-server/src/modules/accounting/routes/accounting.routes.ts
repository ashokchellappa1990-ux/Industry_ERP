import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateQuery } from '../../../core/validators/validate-request';
import * as accountingController from '../controllers/accounting.controller';
import { listChartOfAccountsQuerySchema } from '../validators/accounting.validators';

const router = Router();

/**
 * @openapi
 * /chart-of-accounts:
 *   get:
 *     tags: [Accounting]
 *     summary: List the system-managed Chart of Accounts for an organization (read-only master)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Chart of accounts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 */
router.get('/', requireSession, validateQuery(listChartOfAccountsQuerySchema), accountingController.listChartOfAccounts);

export default router;
