import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateQuery } from '../../../core/validators/validate-request';
import * as purchaseConfigController from '../controllers/purchase-config.controller';
import { purchaseConfigQuerySchema, updatePurchaseConfigSchema } from '../validators/purchase-config.validators';

const router = Router();

/**
 * @openapi
 * /purchase-config:
 *   get:
 *     tags: [PurchaseConfig]
 *     summary: Return one organization's purchasing defaults (Transit Pass enable flag + its per-kg rate), creating them with sensible defaults on first access
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Purchase config retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(purchaseConfigQuerySchema), purchaseConfigController.getConfig);

/**
 * @openapi
 * /purchase-config:
 *   put:
 *     tags: [PurchaseConfig]
 *     summary: Update one organization's purchasing defaults
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Purchase config updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.put('/', requireSession, validateBody(updatePurchaseConfigSchema), purchaseConfigController.updateConfig);

export default router;
