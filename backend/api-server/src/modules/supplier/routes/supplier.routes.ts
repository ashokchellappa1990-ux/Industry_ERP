import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as supplierController from '../controllers/supplier.controller';
import {
  createSupplierSchema,
  supplierIdParamSchema,
  supplierListQuerySchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
} from '../validators/supplier.validators';

const router = Router();

/**
 * @openapi
 * /suppliers:
 *   get:
 *     tags: [Supplier]
 *     summary: List suppliers, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, supplier type, country, state, scope, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Suppliers retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(supplierListQuerySchema), supplierController.listSuppliers);

/**
 * @openapi
 * /suppliers/summary:
 *   get:
 *     tags: [Supplier]
 *     summary: Return total/active/inactive supplier counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, supplierController.getSummaryCounts);

/**
 * @openapi
 * /suppliers:
 *   post:
 *     tags: [Supplier]
 *     summary: Create a new supplier under an organization the current user belongs to
 *     description: The organization must be accessible to the authenticated user and active. A supplier may optionally be scoped to one specific branch of that organization; omitting branchId makes it available to the whole organization.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Supplier created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Supplier code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createSupplierSchema), supplierController.createSupplier);

/**
 * @openapi
 * /suppliers/{supplierId}:
 *   put:
 *     tags: [Supplier]
 *     summary: Update a supplier
 *     description: Bank accounts are replaced in full with the submitted array, in the same transaction as the supplier update.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier not found
 *       409:
 *         description: Supplier code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:supplierId', requireSession, validateParams(supplierIdParamSchema), validateBody(updateSupplierSchema), supplierController.updateSupplier);

/**
 * @openapi
 * /suppliers/{supplierId}/status:
 *   patch:
 *     tags: [Supplier]
 *     summary: Activate or deactivate a supplier
 *     description: A supplier cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:supplierId/status',
  requireSession,
  validateParams(supplierIdParamSchema),
  validateBody(updateSupplierStatusSchema),
  supplierController.updateSupplierStatus,
);

/**
 * @openapi
 * /suppliers/{supplierId}/edit:
 *   get:
 *     tags: [Supplier]
 *     summary: Return the full editable detail of a supplier, including real bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier not found
 */
router.get('/:supplierId/edit', requireSession, validateParams(supplierIdParamSchema), supplierController.getSupplierForEdit);

/**
 * @openapi
 * /suppliers/{supplierId}/view:
 *   get:
 *     tags: [Supplier]
 *     summary: Return a fully name-resolved, read-only detail of a supplier, with masked bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Supplier view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Supplier not found
 */
router.get('/:supplierId/view', requireSession, validateParams(supplierIdParamSchema), supplierController.getSupplierForView);

export default router;
