import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as supplierPpConfigController from '../controllers/supplier-pp-config.controller';
import {
  applicableRateQuerySchema,
  createSupplierPpConfigSchema,
  supplierPpConfigIdParamSchema,
  supplierPpConfigListQuerySchema,
  updateSupplierPpConfigSchema,
  updateSupplierPpConfigStatusSchema,
} from '../validators/supplier-pp-config.validators';

const router = Router();

/**
 * @openapi
 * /supplier-pp-configs:
 *   get:
 *     tags: [SupplierPpConfig]
 *     summary: List Supplier PP Configs, scoped to organizations the current user belongs to
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier PP Configs retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(supplierPpConfigListQuerySchema), supplierPpConfigController.listSupplierPpConfigs);

/**
 * @openapi
 * /supplier-pp-configs/applicable-rate:
 *   get:
 *     tags: [SupplierPpConfig]
 *     summary: Return the applicable PP rate for a supplier+item as of a given date
 *     description: The latest active config row whose effective_from is on or before asOfDate, or null if none exists yet.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Applicable PP rate retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/applicable-rate', requireSession, validateQuery(applicableRateQuerySchema), supplierPpConfigController.getApplicableRate);

/**
 * @openapi
 * /supplier-pp-configs:
 *   post:
 *     tags: [SupplierPpConfig]
 *     summary: Create a new Supplier PP Config under an organization the current user belongs to
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Supplier PP Config created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: A PP rate already exists for this supplier, item and effective date
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createSupplierPpConfigSchema), supplierPpConfigController.createSupplierPpConfig);

/**
 * @openapi
 * /supplier-pp-configs/{configId}:
 *   put:
 *     tags: [SupplierPpConfig]
 *     summary: Update a Supplier PP Config
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier PP Config updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier PP Config not found
 *       409:
 *         description: A PP rate already exists for this supplier, item and effective date
 *       422:
 *         description: Request validation failed
 */
router.put(
  '/:configId',
  requireSession,
  validateParams(supplierPpConfigIdParamSchema),
  validateBody(updateSupplierPpConfigSchema),
  supplierPpConfigController.updateSupplierPpConfig,
);

/**
 * @openapi
 * /supplier-pp-configs/{configId}/status:
 *   patch:
 *     tags: [SupplierPpConfig]
 *     summary: Activate or deactivate a Supplier PP Config
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier PP Config status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier PP Config not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:configId/status',
  requireSession,
  validateParams(supplierPpConfigIdParamSchema),
  validateBody(updateSupplierPpConfigStatusSchema),
  supplierPpConfigController.updateSupplierPpConfigStatus,
);

export default router;
