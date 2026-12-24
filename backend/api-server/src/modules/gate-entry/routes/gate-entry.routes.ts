import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as gateEntryController from '../controllers/gate-entry.controller';
import {
  createGateEntrySchema,
  gateEntryIdParamSchema,
  gateEntryListQuerySchema,
  gateEntryStatusActionSchema,
  gateEntrySummaryQuerySchema,
  updateGateEntrySchema,
} from '../validators/gate-entry.validators';

const router = Router();

/**
 * @openapi
 * /gate-entries:
 *   get:
 *     tags: [GateEntry]
 *     summary: List vehicle gate entries, filterable by organization/branch/entry type/status/date range
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entries retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(gateEntryListQuerySchema), gateEntryController.listGateEntries);

/**
 * @openapi
 * /gate-entries/summary:
 *   get:
 *     tags: [GateEntry]
 *     summary: Get the gate entry status summary counts (waiting/inside factory/loading/completed/exited) across accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entry summary counts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 */
router.get('/summary', requireSession, validateQuery(gateEntrySummaryQuerySchema), gateEntryController.getSummaryCounts);

/**
 * @openapi
 * /gate-entries:
 *   post:
 *     tags: [GateEntry]
 *     summary: Create a vehicle gate entry (Dispatch or Raw Material)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Gate entry created successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Gate entry number already in use
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createGateEntrySchema), gateEntryController.createGateEntry);

/**
 * @openapi
 * /gate-entries/{gateEntryId}/edit:
 *   get:
 *     tags: [GateEntry]
 *     summary: Get a gate entry's raw field values for the edit form
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entry retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Gate entry not found
 */
router.get('/:gateEntryId/edit', requireSession, validateParams(gateEntryIdParamSchema), gateEntryController.getGateEntryForEdit);

/**
 * @openapi
 * /gate-entries/{gateEntryId}/view:
 *   get:
 *     tags: [GateEntry]
 *     summary: Get a gate entry's fully name-resolved detail, including item lines and audit history, for the view page
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entry retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Gate entry not found
 */
router.get('/:gateEntryId/view', requireSession, validateParams(gateEntryIdParamSchema), gateEntryController.getGateEntryForView);

/**
 * @openapi
 * /gate-entries/{gateEntryId}:
 *   put:
 *     tags: [GateEntry]
 *     summary: Update a gate entry (blocked once it has reached the EXITED status)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entry updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Gate entry not found
 *       422:
 *         description: Request validation failed
 */
router.put(
  '/:gateEntryId',
  requireSession,
  validateParams(gateEntryIdParamSchema),
  validateBody(updateGateEntrySchema),
  gateEntryController.updateGateEntry,
);

/**
 * @openapi
 * /gate-entries/{gateEntryId}/status:
 *   patch:
 *     tags: [GateEntry]
 *     summary: Move a gate entry through its lifecycle (move-inside, start-loading, complete, exit)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Gate entry status updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Gate entry not found
 *       422:
 *         description: Request validation failed, or the requested action does not apply from the current status
 */
router.patch(
  '/:gateEntryId/status',
  requireSession,
  validateParams(gateEntryIdParamSchema),
  validateBody(gateEntryStatusActionSchema),
  gateEntryController.transitionGateEntryStatus,
);

export default router;
