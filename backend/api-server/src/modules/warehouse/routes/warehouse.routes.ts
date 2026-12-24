import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as warehouseController from '../controllers/warehouse.controller';
import {
  branchIdParamSchema,
  createWarehouseSchema,
  updateWarehouseSchema,
  updateWarehouseStatusSchema,
  warehouseIdParamSchema,
  warehouseListQuerySchema,
} from '../validators/warehouse.validators';

const router = Router();

/**
 * @openapi
 * /warehouses:
 *   get:
 *     tags: [Warehouse]
 *     summary: List warehouses, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, warehouse type, status, default), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouses retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(warehouseListQuerySchema), warehouseController.listWarehouses);

/**
 * @openapi
 * /warehouses/summary:
 *   get:
 *     tags: [Warehouse]
 *     summary: Return total/active/inactive warehouse counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouse summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, warehouseController.getSummaryCounts);

/**
 * @openapi
 * /warehouses/by-branch/{branchId}:
 *   get:
 *     tags: [Warehouse]
 *     summary: List active warehouses belonging to a branch
 *     description: Used by the Storage Location form's "Belongs To - Warehouse" dropdown.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouses retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/by-branch/:branchId', requireSession, validateParams(branchIdParamSchema), warehouseController.listWarehousesByBranch);

/**
 * @openapi
 * /warehouses:
 *   post:
 *     tags: [Warehouse]
 *     summary: Create a new warehouse under a branch the current user belongs to
 *     description: The organization and branch must be accessible to the authenticated user and active. Tenant context is derived from the selected organization and validated server-side.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Warehouse created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Warehouse code already exists under the selected branch
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createWarehouseSchema), warehouseController.createWarehouse);

/**
 * @openapi
 * /warehouses/{warehouseId}:
 *   put:
 *     tags: [Warehouse]
 *     summary: Update a warehouse
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouse updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Warehouse not found
 *       409:
 *         description: Warehouse code already exists under the selected branch
 *       422:
 *         description: Request validation failed
 */
router.put('/:warehouseId', requireSession, validateParams(warehouseIdParamSchema), validateBody(updateWarehouseSchema), warehouseController.updateWarehouse);

/**
 * @openapi
 * /warehouses/{warehouseId}/status:
 *   patch:
 *     tags: [Warehouse]
 *     summary: Activate or deactivate a warehouse
 *     description: A warehouse cannot be activated while its parent branch or organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouse status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Warehouse not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:warehouseId/status',
  requireSession,
  validateParams(warehouseIdParamSchema),
  validateBody(updateWarehouseStatusSchema),
  warehouseController.updateWarehouseStatus,
);

/**
 * @openapi
 * /warehouses/{warehouseId}/edit:
 *   get:
 *     tags: [Warehouse]
 *     summary: Return the full editable detail of a warehouse
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouse edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Warehouse not found
 */
router.get('/:warehouseId/edit', requireSession, validateParams(warehouseIdParamSchema), warehouseController.getWarehouseForEdit);

/**
 * @openapi
 * /warehouses/{warehouseId}/view:
 *   get:
 *     tags: [Warehouse]
 *     summary: Return a fully name-resolved, read-only detail of a warehouse, including its storage location count
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Warehouse view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Warehouse not found
 */
router.get('/:warehouseId/view', requireSession, validateParams(warehouseIdParamSchema), warehouseController.getWarehouseForView);

export default router;
