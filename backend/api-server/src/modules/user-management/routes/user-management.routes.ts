import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as userController from '../controllers/user-management.controller';
import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  userListQuerySchema,
} from '../validators/user-management.validators';

const router = Router();

/**
 * @openapi
 * /users:
 *   get:
 *     tags: [User]
 *     summary: List users belonging to organizations the current user has an active membership in
 *     description: Supports search, filtering (organization, role, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(userListQuerySchema), userController.listUsers);

/**
 * @openapi
 * /users/summary:
 *   get:
 *     tags: [User]
 *     summary: Return total/active/suspended user counts for users visible to the current user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, userController.getSummaryCounts);

/**
 * @openapi
 * /users:
 *   post:
 *     tags: [User]
 *     summary: Create a new user under an organization the current user belongs to, with a role
 *     description: Sets a temporary password directly (there is no email/invite-link infrastructure yet) - the created account must change it on first login.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: User created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: An account with this username, email or mobile number already exists
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createUserSchema), userController.createUser);

/**
 * @openapi
 * /users/{userId}:
 *   put:
 *     tags: [User]
 *     summary: Update a user's profile and role
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: User not found
 *       409:
 *         description: An account with this email or mobile number already exists
 *       422:
 *         description: Request validation failed
 */
router.put('/:userId', requireSession, validateParams(userIdParamSchema), validateBody(updateUserSchema), userController.updateUser);

/**
 * @openapi
 * /users/{userId}/status:
 *   patch:
 *     tags: [User]
 *     summary: Suspend or reactivate a user's access to the organization
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: User not found
 *       422:
 *         description: Request validation failed
 */
router.patch('/:userId/status', requireSession, validateParams(userIdParamSchema), validateBody(updateUserStatusSchema), userController.updateUserStatus);

/**
 * @openapi
 * /users/{userId}/edit:
 *   get:
 *     tags: [User]
 *     summary: Return the full editable detail of a user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: User not found
 */
router.get('/:userId/edit', requireSession, validateParams(userIdParamSchema), userController.getUserForEdit);

/**
 * @openapi
 * /users/{userId}/view:
 *   get:
 *     tags: [User]
 *     summary: Return a fully name-resolved, read-only detail of a user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: User not found
 */
router.get('/:userId/view', requireSession, validateParams(userIdParamSchema), userController.getUserForView);

export default router;
