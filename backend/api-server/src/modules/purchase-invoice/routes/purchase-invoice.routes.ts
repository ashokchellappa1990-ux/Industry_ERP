import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as purchaseInvoiceController from '../controllers/purchase-invoice.controller';
import {
  byGrnQuerySchema,
  cancelPurchaseInvoiceSchema,
  grnIdParamSchema,
  postPurchaseInvoiceSchema,
  previewPurchaseInvoiceQuerySchema,
  purchaseInvoiceIdParamSchema,
} from '../validators/purchase-invoice.validators';

const router = Router();

/**
 * @openapi
 * /purchase-invoices:
 *   post:
 *     tags: [PurchaseInvoice]
 *     summary: Post a purchase invoice from a GRN - creates the real accounting postings (GL/purchase, GST input credit, supplier payable)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Purchase invoice posted successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization or GRN not found or not accessible
 *       409:
 *         description: This GRN already has a posted purchase invoice, or the invoice number is already in use
 *       422:
 *         description: Request validation failed, or the GRN is cancelled
 */
router.post('/', requireSession, validateBody(postPurchaseInvoiceSchema), purchaseInvoiceController.postPurchaseInvoice);

/**
 * @openapi
 * /purchase-invoices/preview:
 *   get:
 *     tags: [PurchaseInvoice]
 *     summary: Preview what posting a GRN's purchase invoice would produce (items, GST split, posting lines) - nothing is written
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Preview generated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization or GRN not found or not accessible
 *       409:
 *         description: This GRN already has a posted purchase invoice, or the supplier invoice number is already in use
 *       422:
 *         description: Request validation failed, or the GRN is cancelled, or a required GSTIN is missing
 */
router.get('/preview', requireSession, validateQuery(previewPurchaseInvoiceQuerySchema), purchaseInvoiceController.previewPurchaseInvoice);

/**
 * @openapi
 * /purchase-invoices/by-grn/{grnId}:
 *   get:
 *     tags: [PurchaseInvoice]
 *     summary: Get the purchase invoice posted for a GRN, if any
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Purchase invoice retrieved successfully, or none found for this GRN
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 */
router.get('/by-grn/:grnId', requireSession, validateParams(grnIdParamSchema), validateQuery(byGrnQuerySchema), purchaseInvoiceController.getPurchaseInvoiceByGrnId);

/**
 * @openapi
 * /purchase-invoices/{purchaseInvoiceId}/cancel:
 *   post:
 *     tags: [PurchaseInvoice]
 *     summary: Cancel a posted purchase invoice - posts an equal-and-opposite reversing journal entry
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Purchase invoice cancelled successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Purchase invoice not found
 *       422:
 *         description: Request validation failed, or the invoice is not currently Posted
 */
router.post(
  '/:purchaseInvoiceId/cancel',
  requireSession,
  validateParams(purchaseInvoiceIdParamSchema),
  validateBody(cancelPurchaseInvoiceSchema),
  purchaseInvoiceController.cancelPurchaseInvoice,
);

export default router;
