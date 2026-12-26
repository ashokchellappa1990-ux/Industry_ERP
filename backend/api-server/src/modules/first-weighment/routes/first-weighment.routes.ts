import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as firstWeighmentController from '../controllers/first-weighment.controller';
import {
  createFirstWeighmentSchema,
  firstWeighmentIdParamSchema,
  firstWeighmentListQuerySchema,
  firstWeighmentSummaryQuerySchema,
  updateFirstWeighmentSchema,
} from '../validators/first-weighment.validators';

const router = Router();

/**
 * @openapi
 * /first-weighments/eligible-gate-entries:
 *   get:
 *     tags: [FirstWeighment]
 *     summary: List gate entries that do not yet have a first weighment recorded (the Pending tab), filterable and paginated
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
  validateQuery(firstWeighmentListQuerySchema),
  firstWeighmentController.listEligibleGateEntries,
);

/**
 * @openapi
 * /first-weighments/summary:
 *   get:
 *     tags: [FirstWeighment]
 *     summary: Get the first weighment stat-card counts (today's count/weight, pending, completed)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: First weighment summary counts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 */
router.get('/summary', requireSession, validateQuery(firstWeighmentSummaryQuerySchema), firstWeighmentController.getSummaryCounts);

/**
 * @openapi
 * /first-weighments:
 *   get:
 *     tags: [FirstWeighment]
 *     summary: List already-recorded first weighments (the Completed tab), filterable and paginated
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Completed first weighments retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *   post:
 *     tags: [FirstWeighment]
 *     summary: Record the first (pre-loading / pre-unloading) weighment for a gate entry
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: First weighment recorded successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Gate entry not found or not accessible
 *       409:
 *         description: A first weighment already exists for this gate entry
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(firstWeighmentListQuerySchema), firstWeighmentController.listCompleted);
router.post('/', requireSession, validateBody(createFirstWeighmentSchema), firstWeighmentController.createFirstWeighment);

/**
 * @openapi
 * /first-weighments/{id}:
 *   get:
 *     tags: [FirstWeighment]
 *     summary: Get the full detail of one recorded first weighment, for the View page and printable token
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: First weighment detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: First weighment not found or not accessible
 *   put:
 *     tags: [FirstWeighment]
 *     summary: Update a previously recorded first weighment
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: First weighment updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: First weighment not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/:id', requireSession, validateParams(firstWeighmentIdParamSchema), firstWeighmentController.getFirstWeighmentDetail);
router.put(
  '/:id',
  requireSession,
  validateParams(firstWeighmentIdParamSchema),
  validateBody(updateFirstWeighmentSchema),
  firstWeighmentController.updateFirstWeighment,
);

export default router;
