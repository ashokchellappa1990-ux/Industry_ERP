import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as secondWeighmentController from '../controllers/second-weighment.controller';
import {
  createSecondWeighmentSchema,
  secondWeighmentIdParamSchema,
  secondWeighmentListQuerySchema,
  secondWeighmentSummaryQuerySchema,
  updateSecondWeighmentSchema,
} from '../validators/second-weighment.validators';

const router = Router();

/**
 * @openapi
 * /second-weighments/eligible-gate-entries:
 *   get:
 *     tags: [SecondWeighment]
 *     summary: List gate entries that have a first weighment but no second weighment yet (the Pending tab), filterable and paginated
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Eligible gate entries retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 */
router.get(
  '/eligible-gate-entries',
  requireSession,
  validateQuery(secondWeighmentListQuerySchema),
  secondWeighmentController.listEligibleGateEntries,
);

/**
 * @openapi
 * /second-weighments/summary:
 *   get:
 *     tags: [SecondWeighment]
 *     summary: Get the second weighment stat-card counts (today's count/net weight, pending, completed)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Second weighment summary counts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 */
router.get('/summary', requireSession, validateQuery(secondWeighmentSummaryQuerySchema), secondWeighmentController.getSummaryCounts);

/**
 * @openapi
 * /second-weighments:
 *   get:
 *     tags: [SecondWeighment]
 *     summary: List already-recorded second weighments (the Completed tab), filterable and paginated
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Completed second weighments retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *   post:
 *     tags: [SecondWeighment]
 *     summary: Record the second (post-loading / post-unloading) weighment for a gate entry, computing the net weight server-side
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Second weighment recorded successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Gate entry not found or not accessible
 *       409:
 *         description: A second weighment already exists for this gate entry
 *       422:
 *         description: Request validation failed, or the first weighment has not been recorded yet
 */
router.get('/', requireSession, validateQuery(secondWeighmentListQuerySchema), secondWeighmentController.listCompleted);
router.post('/', requireSession, validateBody(createSecondWeighmentSchema), secondWeighmentController.createSecondWeighment);

/**
 * @openapi
 * /second-weighments/{id}:
 *   get:
 *     tags: [SecondWeighment]
 *     summary: Get the full detail of one recorded second weighment, for the View page and printable token
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Second weighment detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Second weighment not found or not accessible
 *   put:
 *     tags: [SecondWeighment]
 *     summary: Update a previously recorded second weighment, recomputing the net weight server-side
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Second weighment updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Second weighment not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/:id', requireSession, validateParams(secondWeighmentIdParamSchema), secondWeighmentController.getSecondWeighmentDetail);
router.put(
  '/:id',
  requireSession,
  validateParams(secondWeighmentIdParamSchema),
  validateBody(updateSecondWeighmentSchema),
  secondWeighmentController.updateSecondWeighment,
);

export default router;
