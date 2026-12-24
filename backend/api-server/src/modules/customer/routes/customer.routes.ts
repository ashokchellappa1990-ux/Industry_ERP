import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as customerController from '../controllers/customer.controller';
import {
  createCustomerSchema,
  customerIdParamSchema,
  customerListQuerySchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
} from '../validators/customer.validators';

const router = Router();

/**
 * @openapi
 * /customers:
 *   get:
 *     tags: [Customer]
 *     summary: List customers, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, customer type, country, state, scope, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customers retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(customerListQuerySchema), customerController.listCustomers);

/**
 * @openapi
 * /customers/summary:
 *   get:
 *     tags: [Customer]
 *     summary: Return total/active/inactive customer counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customer summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, customerController.getSummaryCounts);

/**
 * @openapi
 * /customers:
 *   post:
 *     tags: [Customer]
 *     summary: Create a new customer under an organization the current user belongs to
 *     description: The organization must be accessible to the authenticated user and active. A customer may optionally be scoped to one specific branch of that organization; omitting branchId makes it available to the whole organization.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Customer created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Customer code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createCustomerSchema), customerController.createCustomer);

/**
 * @openapi
 * /customers/{customerId}:
 *   put:
 *     tags: [Customer]
 *     summary: Update a customer
 *     description: Bank accounts are replaced in full with the submitted array, in the same transaction as the customer update.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customer updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Customer not found
 *       409:
 *         description: Customer code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:customerId', requireSession, validateParams(customerIdParamSchema), validateBody(updateCustomerSchema), customerController.updateCustomer);

/**
 * @openapi
 * /customers/{customerId}/status:
 *   patch:
 *     tags: [Customer]
 *     summary: Activate or deactivate a customer
 *     description: A customer cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customer status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Customer not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:customerId/status',
  requireSession,
  validateParams(customerIdParamSchema),
  validateBody(updateCustomerStatusSchema),
  customerController.updateCustomerStatus,
);

/**
 * @openapi
 * /customers/{customerId}/edit:
 *   get:
 *     tags: [Customer]
 *     summary: Return the full editable detail of a customer, including real bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customer edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Customer not found
 */
router.get('/:customerId/edit', requireSession, validateParams(customerIdParamSchema), customerController.getCustomerForEdit);

/**
 * @openapi
 * /customers/{customerId}/view:
 *   get:
 *     tags: [Customer]
 *     summary: Return a fully name-resolved, read-only detail of a customer, with masked bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Customer view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Customer not found
 */
router.get('/:customerId/view', requireSession, validateParams(customerIdParamSchema), customerController.getCustomerForView);

export default router;
