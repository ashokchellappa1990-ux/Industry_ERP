import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as branchController from '../controllers/branch.controller';
import {
  branchIdParamSchema,
  branchListQuerySchema,
  createBranchSchema,
  parentBranchOptionsQuerySchema,
  updateBranchSchema,
  updateBranchStatusSchema,
} from '../validators/branch.validators';

const router = Router();

/**
 * @openapi
 * /branches:
 *   get:
 *     tags: [Branch]
 *     summary: List branches, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, entity type, country, state, district, status, primary branch), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branches retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(branchListQuerySchema), branchController.listBranches);

/**
 * @openapi
 * /branches/summary:
 *   get:
 *     tags: [Branch]
 *     summary: Return total/active/inactive branch counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branch summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, branchController.getSummaryCounts);

/**
 * @openapi
 * /branches/parent-options:
 *   get:
 *     tags: [Branch]
 *     summary: List active branches available as a Parent Branch for the given organization
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Parent branch options retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/parent-options', requireSession, validateQuery(parentBranchOptionsQuerySchema), branchController.listParentBranchOptions);

/**
 * @openapi
 * /branches:
 *   post:
 *     tags: [Branch]
 *     summary: Create a new branch under an organization the current user belongs to
 *     description: The organization must be accessible to the authenticated user and active. Tenant context is derived from the selected organization and validated server-side.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Branch created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Branch code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createBranchSchema), branchController.createBranch);

/**
 * @openapi
 * /branches/{branchId}:
 *   put:
 *     tags: [Branch]
 *     summary: Update a branch
 *     description: Bank accounts are replaced in full with the submitted array, in the same transaction as the branch update.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branch updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Branch not found
 *       409:
 *         description: Branch code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:branchId', requireSession, validateParams(branchIdParamSchema), validateBody(updateBranchSchema), branchController.updateBranch);

/**
 * @openapi
 * /branches/{branchId}/status:
 *   patch:
 *     tags: [Branch]
 *     summary: Activate or deactivate a branch
 *     description: A branch cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branch status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Branch not found
 *       422:
 *         description: Request validation failed
 */
router.patch(
  '/:branchId/status',
  requireSession,
  validateParams(branchIdParamSchema),
  validateBody(updateBranchStatusSchema),
  branchController.updateBranchStatus,
);

/**
 * @openapi
 * /branches/{branchId}/edit:
 *   get:
 *     tags: [Branch]
 *     summary: Return the full editable detail of a branch, including real bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branch edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Branch not found
 */
router.get('/:branchId/edit', requireSession, validateParams(branchIdParamSchema), branchController.getBranchForEdit);

/**
 * @openapi
 * /branches/{branchId}/view:
 *   get:
 *     tags: [Branch]
 *     summary: Return a fully name-resolved, read-only detail of a branch, with masked bank account numbers
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Branch view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Branch not found
 */
router.get('/:branchId/view', requireSession, validateParams(branchIdParamSchema), branchController.getBranchForView);

export default router;
