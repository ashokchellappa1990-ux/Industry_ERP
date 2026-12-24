import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as vehicleController from '../controllers/vehicle.controller';
import {
  createVehicleSchema,
  updateVehicleSchema,
  updateVehicleStatusSchema,
  vehicleIdParamSchema,
  vehicleListQuerySchema,
} from '../validators/vehicle.validators';

const router = Router();

/**
 * @openapi
 * /vehicles:
 *   get:
 *     tags: [Vehicle]
 *     summary: List vehicles, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, owner type, transport company, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicles retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(vehicleListQuerySchema), vehicleController.listVehicles);

/**
 * @openapi
 * /vehicles/summary:
 *   get:
 *     tags: [Vehicle]
 *     summary: Return total/active/inactive vehicle counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicle summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, vehicleController.getSummaryCounts);

/**
 * @openapi
 * /vehicles:
 *   post:
 *     tags: [Vehicle]
 *     summary: Create a new vehicle under an organization the current user belongs to
 *     description: ownerType gates which Angular form section is shown (short "Vehicle Details" vs full profile) but only vehicleNo is required at the API layer - every other field is optional regardless of ownerType.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Vehicle created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Vehicle No already exists under this tenant
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createVehicleSchema), vehicleController.createVehicle);

/**
 * @openapi
 * /vehicles/{vehicleId}:
 *   put:
 *     tags: [Vehicle]
 *     summary: Update a vehicle
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicle updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Vehicle not found
 *       409:
 *         description: Vehicle No already exists under this tenant
 *       422:
 *         description: Request validation failed
 */
router.put('/:vehicleId', requireSession, validateParams(vehicleIdParamSchema), validateBody(updateVehicleSchema), vehicleController.updateVehicle);

/**
 * @openapi
 * /vehicles/{vehicleId}/status:
 *   patch:
 *     tags: [Vehicle]
 *     summary: Activate or deactivate a vehicle
 *     description: A vehicle cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicle status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Vehicle not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:vehicleId/status',
  requireSession,
  validateParams(vehicleIdParamSchema),
  validateBody(updateVehicleStatusSchema),
  vehicleController.updateVehicleStatus,
);

/**
 * @openapi
 * /vehicles/{vehicleId}/edit:
 *   get:
 *     tags: [Vehicle]
 *     summary: Return the full editable detail of a vehicle
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicle edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Vehicle not found
 */
router.get('/:vehicleId/edit', requireSession, validateParams(vehicleIdParamSchema), vehicleController.getVehicleForEdit);

/**
 * @openapi
 * /vehicles/{vehicleId}/view:
 *   get:
 *     tags: [Vehicle]
 *     summary: Return a fully name-resolved, read-only detail of a vehicle
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Vehicle view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Vehicle not found
 */
router.get('/:vehicleId/view', requireSession, validateParams(vehicleIdParamSchema), vehicleController.getVehicleForView);

export default router;
