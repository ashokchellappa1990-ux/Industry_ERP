import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as storageLocationController from '../controllers/storage-location.controller';
import {
  branchIdParamSchema,
  createStorageLocationSchema,
  storageLocationIdParamSchema,
  storageLocationListQuerySchema,
  updateStorageLocationSchema,
  updateStorageLocationStatusSchema,
  warehouseIdParamSchema,
} from '../validators/storage-location.validators';

const router = Router();

/**
 * @openapi
 * /storage-locations:
 *   get:
 *     tags: [StorageLocation]
 *     summary: List storage locations, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, warehouse, type, storage structure, status), sorting via a fixed column allowlist, and pagination. storageStructure=branch returns only locations with no warehouse; storageStructure=warehouse returns only locations assigned to a warehouse.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Locations retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(storageLocationListQuerySchema), storageLocationController.listStorageLocations);

/**
 * @openapi
 * /storage-locations/summary:
 *   get:
 *     tags: [StorageLocation]
 *     summary: Return total/active/inactive storage location counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Location summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, storageLocationController.getSummaryCounts);

/**
 * @openapi
 * /storage-locations/by-branch/{branchId}:
 *   get:
 *     tags: [StorageLocation]
 *     summary: List active storage locations (branch-level and warehouse-level) belonging to a branch
 *     description: Used by the Parent Storage Location dropdown.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Locations retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/by-branch/:branchId', requireSession, validateParams(branchIdParamSchema), storageLocationController.listStorageLocationsByBranch);

/**
 * @openapi
 * /storage-locations/by-warehouse/{warehouseId}:
 *   get:
 *     tags: [StorageLocation]
 *     summary: List active storage locations belonging to a specific warehouse
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Locations retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/by-warehouse/:warehouseId', requireSession, validateParams(warehouseIdParamSchema), storageLocationController.listStorageLocationsByWarehouse);

/**
 * @openapi
 * /storage-locations:
 *   post:
 *     tags: [StorageLocation]
 *     summary: Create a new storage location directly under a branch, or optionally under a warehouse within that branch
 *     description: warehouseId is optional - a storage location is never mandatorily dependent on a warehouse. When provided, the warehouse must belong to the same organization and branch. The organization and branch must be accessible to the authenticated user and active.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Storage Location created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Storage Location Code already exists under the selected branch or warehouse
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createStorageLocationSchema), storageLocationController.createStorageLocation);

/**
 * @openapi
 * /storage-locations/{storageLocationId}:
 *   put:
 *     tags: [StorageLocation]
 *     summary: Update a storage location
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Location updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Storage Location not found
 *       409:
 *         description: Storage Location Code already exists under the selected branch or warehouse
 *       422:
 *         description: Request validation failed
 */
router.put(
  '/:storageLocationId',
  requireSession,
  validateParams(storageLocationIdParamSchema),
  validateBody(updateStorageLocationSchema),
  storageLocationController.updateStorageLocation,
);

/**
 * @openapi
 * /storage-locations/{storageLocationId}/status:
 *   patch:
 *     tags: [StorageLocation]
 *     summary: Activate or deactivate a storage location
 *     description: A storage location cannot be activated while its parent branch, warehouse (if any) or organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Location status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Storage Location not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:storageLocationId/status',
  requireSession,
  validateParams(storageLocationIdParamSchema),
  validateBody(updateStorageLocationStatusSchema),
  storageLocationController.updateStorageLocationStatus,
);

/**
 * @openapi
 * /storage-locations/{storageLocationId}/edit:
 *   get:
 *     tags: [StorageLocation]
 *     summary: Return the full editable detail of a storage location
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Location edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Storage Location not found
 */
router.get('/:storageLocationId/edit', requireSession, validateParams(storageLocationIdParamSchema), storageLocationController.getStorageLocationForEdit);

/**
 * @openapi
 * /storage-locations/{storageLocationId}/view:
 *   get:
 *     tags: [StorageLocation]
 *     summary: Return a fully name-resolved, read-only detail of a storage location
 *     description: warehouseName is null for a branch-level location - the frontend should render this as "Not Applicable".
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Storage Location view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Storage Location not found
 */
router.get('/:storageLocationId/view', requireSession, validateParams(storageLocationIdParamSchema), storageLocationController.getStorageLocationForView);

export default router;
