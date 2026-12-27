import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as grnController from '../controllers/grn.controller';
import {
  createGrnSchema,
  grnEligibleGateEntryQuerySchema,
  grnIdParamSchema,
  grnListQuerySchema,
  grnStatusActionSchema,
  updateGrnSchema,
} from '../validators/grn.validators';

const router = Router();

/**
 * @openapi
 * /grns:
 *   get:
 *     tags: [GoodsReceiptNote]
 *     summary: List goods receipt notes, filterable by organization/branch/supplier/source type/status/date range
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt notes retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(grnListQuerySchema), grnController.listGrns);

/**
 * @openapi
 * /grns/summary:
 *   get:
 *     tags: [GoodsReceiptNote]
 *     summary: Get the GRN status summary counts (draft/posted/cancelled/unpaid) across accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt note summary counts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 */
router.get('/summary', requireSession, grnController.getSummaryCounts);

/**
 * @openapi
 * /grns/eligible-gate-entries:
 *   get:
 *     tags: [GoodsReceiptNote]
 *     summary: List completed inbound (RAW_MATERIAL) gate entries with both weighments recorded, not yet converted into a GRN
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
router.get('/eligible-gate-entries', requireSession, validateQuery(grnEligibleGateEntryQuerySchema), grnController.listEligibleGateEntries);

/**
 * @openapi
 * /grns:
 *   post:
 *     tags: [GoodsReceiptNote]
 *     summary: Create a goods receipt note (manual entry, or from a completed gate entry)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Goods receipt note created successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: GRN number already in use, or the gate entry has already been used for another GRN
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createGrnSchema), grnController.createGrn);

/**
 * @openapi
 * /grns/{grnId}/edit:
 *   get:
 *     tags: [GoodsReceiptNote]
 *     summary: Get a GRN's raw field values for the edit form
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt note retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Goods receipt note not found
 */
router.get('/:grnId/edit', requireSession, validateParams(grnIdParamSchema), grnController.getGrnForEdit);

/**
 * @openapi
 * /grns/{grnId}/view:
 *   get:
 *     tags: [GoodsReceiptNote]
 *     summary: Get a GRN's fully name-resolved detail, including item lines, bill summary and audit history, for the view page
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt note retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Goods receipt note not found
 */
router.get('/:grnId/view', requireSession, validateParams(grnIdParamSchema), grnController.getGrnForView);

/**
 * @openapi
 * /grns/{grnId}:
 *   put:
 *     tags: [GoodsReceiptNote]
 *     summary: Update a goods receipt note (only while it is still in Draft)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt note updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Goods receipt note not found
 *       422:
 *         description: Request validation failed
 */
router.put('/:grnId', requireSession, validateParams(grnIdParamSchema), validateBody(updateGrnSchema), grnController.updateGrn);

/**
 * @openapi
 * /grns/{grnId}/status:
 *   patch:
 *     tags: [GoodsReceiptNote]
 *     summary: Move a GRN through its lifecycle (post, cancel)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Goods receipt note status updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Goods receipt note not found
 *       422:
 *         description: Request validation failed, or the requested action does not apply from the current status
 */
router.patch('/:grnId/status', requireSession, validateParams(grnIdParamSchema), validateBody(grnStatusActionSchema), grnController.transitionGrnStatus);

export default router;
