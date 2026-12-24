import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as transportCompanyController from '../controllers/transport-company.controller';
import {
  createTransportCompanySchema,
  transportCompanyIdParamSchema,
  transportCompanyListQuerySchema,
  transportCompanyOptionsQuerySchema,
  updateTransportCompanySchema,
  updateTransportCompanyStatusSchema,
} from '../validators/transport-company.validators';

const router = Router();

/**
 * @openapi
 * /transport-companies:
 *   get:
 *     tags: [TransportCompany]
 *     summary: List transport companies, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport companies retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(transportCompanyListQuerySchema), transportCompanyController.listTransportCompanies);

/**
 * @openapi
 * /transport-companies/summary:
 *   get:
 *     tags: [TransportCompany]
 *     summary: Return total/active/inactive transport company counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, transportCompanyController.getSummaryCounts);

/**
 * @openapi
 * /transport-companies/options:
 *   get:
 *     tags: [TransportCompany]
 *     summary: Return active transport companies for one organization, for use in a picker (e.g. Vehicle Setup's Transporter field)
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company options retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/options', requireSession, validateQuery(transportCompanyOptionsQuerySchema), transportCompanyController.listTransportCompanyOptions);

/**
 * @openapi
 * /transport-companies:
 *   post:
 *     tags: [TransportCompany]
 *     summary: Create a new transport company under an organization the current user belongs to
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Transport company created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Transport Company Code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createTransportCompanySchema), transportCompanyController.createTransportCompany);

/**
 * @openapi
 * /transport-companies/{transportCompanyId}:
 *   put:
 *     tags: [TransportCompany]
 *     summary: Update a transport company
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Transport company not found
 *       409:
 *         description: Transport Company Code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.put(
  '/:transportCompanyId',
  requireSession,
  validateParams(transportCompanyIdParamSchema),
  validateBody(updateTransportCompanySchema),
  transportCompanyController.updateTransportCompany,
);

/**
 * @openapi
 * /transport-companies/{transportCompanyId}/status:
 *   patch:
 *     tags: [TransportCompany]
 *     summary: Activate or deactivate a transport company
 *     description: A transport company cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Transport company not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:transportCompanyId/status',
  requireSession,
  validateParams(transportCompanyIdParamSchema),
  validateBody(updateTransportCompanyStatusSchema),
  transportCompanyController.updateTransportCompanyStatus,
);

/**
 * @openapi
 * /transport-companies/{transportCompanyId}/edit:
 *   get:
 *     tags: [TransportCompany]
 *     summary: Return the full editable detail of a transport company
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Transport company not found
 */
router.get('/:transportCompanyId/edit', requireSession, validateParams(transportCompanyIdParamSchema), transportCompanyController.getTransportCompanyForEdit);

/**
 * @openapi
 * /transport-companies/{transportCompanyId}/view:
 *   get:
 *     tags: [TransportCompany]
 *     summary: Return a fully name-resolved, read-only detail of a transport company
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Transport company view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Transport company not found
 */
router.get('/:transportCompanyId/view', requireSession, validateParams(transportCompanyIdParamSchema), transportCompanyController.getTransportCompanyForView);

export default router;
