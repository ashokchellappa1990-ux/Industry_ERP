import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as discountController from '../controllers/discount.controller';
import {
  createDiscountSchema,
  discountIdParamSchema,
  discountListQuerySchema,
  updateDiscountSchema,
  updateDiscountStatusSchema,
} from '../validators/discount.validators';

const router = Router();

/**
 * @openapi
 * /discounts:
 *   get:
 *     tags: [Discount]
 *     summary: List discounts, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, scope, customer, item, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discounts retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(discountListQuerySchema), discountController.listDiscounts);

/**
 * @openapi
 * /discounts/summary:
 *   get:
 *     tags: [Discount]
 *     summary: Return total/active/inactive discount counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discount summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, discountController.getSummaryCounts);

/**
 * @openapi
 * /discounts:
 *   post:
 *     tags: [Discount]
 *     summary: Create a new discount under an organization the current user belongs to
 *     description: discountScope determines which of customerId/itemId are required - general (neither), customer (customerId only), item (itemId only), customer_item (both). discountValueType determines whether discountValue is a percentage (0-100, no currency) or a flat amount (currency required). At most one active discount may exist per organization/scope/customer/item combination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Discount created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Discount code already exists, or an active discount already exists for this scope/customer/item combination
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createDiscountSchema), discountController.createDiscount);

/**
 * @openapi
 * /discounts/{discountId}:
 *   put:
 *     tags: [Discount]
 *     summary: Update a discount
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discount updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Discount not found
 *       409:
 *         description: Discount code already exists, or an active discount already exists for this scope/customer/item combination
 *       422:
 *         description: Request validation failed
 */
router.put('/:discountId', requireSession, validateParams(discountIdParamSchema), validateBody(updateDiscountSchema), discountController.updateDiscount);

/**
 * @openapi
 * /discounts/{discountId}/status:
 *   patch:
 *     tags: [Discount]
 *     summary: Activate or deactivate a discount
 *     description: A discount cannot be activated while its parent organization is inactive, or while another active discount already exists for the same scope/customer/item combination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discount status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Discount not found
 *       409:
 *         description: An active discount already exists for this scope/customer/item combination
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:discountId/status',
  requireSession,
  validateParams(discountIdParamSchema),
  validateBody(updateDiscountStatusSchema),
  discountController.updateDiscountStatus,
);

/**
 * @openapi
 * /discounts/{discountId}/edit:
 *   get:
 *     tags: [Discount]
 *     summary: Return the full editable detail of a discount
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discount edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Discount not found
 */
router.get('/:discountId/edit', requireSession, validateParams(discountIdParamSchema), discountController.getDiscountForEdit);

/**
 * @openapi
 * /discounts/{discountId}/view:
 *   get:
 *     tags: [Discount]
 *     summary: Return a fully name-resolved, read-only detail of a discount
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Discount view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Discount not found
 */
router.get('/:discountId/view', requireSession, validateParams(discountIdParamSchema), discountController.getDiscountForView);

export default router;
