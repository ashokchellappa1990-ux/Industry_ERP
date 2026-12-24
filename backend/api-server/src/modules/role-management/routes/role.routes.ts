import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as roleController from '../controllers/role.controller';
import {
  createRoleSchema,
  myPermissionsQuerySchema,
  roleIdParamSchema,
  roleListQuerySchema,
  roleOptionsQuerySchema,
  updateRoleSchema,
  updateRoleStatusSchema,
} from '../validators/role.validators';

const router = Router();

/**
 * @openapi
 * /roles:
 *   get:
 *     tags: [Role]
 *     summary: List roles visible to the current user
 *     description: Always includes the platform system roles (ADMIN, MEMBER) plus any custom role belonging to an organization the user has an active membership in. Supports search, filtering (organization, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Roles retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(roleListQuerySchema), roleController.listRoles);

/**
 * @openapi
 * /roles/summary:
 *   get:
 *     tags: [Role]
 *     summary: Return total/active/inactive role counts for roles visible to the current user
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, roleController.getSummaryCounts);

/**
 * @openapi
 * /roles/permissions:
 *   get:
 *     tags: [Role]
 *     summary: Return the platform-seeded permission registry, grouped by module
 *     description: Used to render the Role Setup permission matrix (one row per module, one column per action - View/Create/Edit/Activate-Deactivate).
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Permission catalog retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/permissions', requireSession, roleController.getPermissionCatalog);

/**
 * @openapi
 * /roles/my-permissions:
 *   get:
 *     tags: [Role]
 *     summary: Return the current user's own granted permissions in one organization
 *     description: Not permission-gated beyond requiring a session - every authenticated user must be able to ask what they can do, used by the frontend to drive menu/button visibility. The backend's own per-action checks remain the real authorization boundary regardless of this response.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: My permissions retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/my-permissions', requireSession, validateQuery(myPermissionsQuerySchema), roleController.getMyPermissions);

/**
 * @openapi
 * /roles/options:
 *   get:
 *     tags: [Role]
 *     summary: Return active roles visible to one organization, for the User Master role picker
 *     description: Includes the platform system roles (ADMIN, MEMBER) plus that organization's own active custom roles.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role options retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/options', requireSession, validateQuery(roleOptionsQuerySchema), roleController.listRoleOptions);

/**
 * @openapi
 * /roles:
 *   post:
 *     tags: [Role]
 *     summary: Create a new custom role under an organization the current user belongs to
 *     description: permissionIds selects which (module, action) permissions from the registry this role grants.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Role created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: A role with this code already exists for this organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createRoleSchema), roleController.createRole);

/**
 * @openapi
 * /roles/{roleId}:
 *   put:
 *     tags: [Role]
 *     summary: Update a custom role
 *     description: System roles (ADMIN, MEMBER) cannot be modified.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: System roles cannot be modified
 *       404:
 *         description: Role not found
 *       409:
 *         description: A role with this code already exists for this organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:roleId', requireSession, validateParams(roleIdParamSchema), validateBody(updateRoleSchema), roleController.updateRole);

/**
 * @openapi
 * /roles/{roleId}/status:
 *   patch:
 *     tags: [Role]
 *     summary: Activate or deactivate a custom role
 *     description: System roles (ADMIN, MEMBER) cannot be modified.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role status updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: System roles cannot be modified
 *       404:
 *         description: Role not found
 *       422:
 *         description: Request validation failed
 */
router.patch('/:roleId/status', requireSession, validateParams(roleIdParamSchema), validateBody(updateRoleStatusSchema), roleController.updateRoleStatus);

/**
 * @openapi
 * /roles/{roleId}/edit:
 *   get:
 *     tags: [Role]
 *     summary: Return the full editable detail of a role, including its granted permission ids
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Role not found
 */
router.get('/:roleId/edit', requireSession, validateParams(roleIdParamSchema), roleController.getRoleForEdit);

/**
 * @openapi
 * /roles/{roleId}/view:
 *   get:
 *     tags: [Role]
 *     summary: Return a fully name-resolved, read-only detail of a role
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Role view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Role not found
 */
router.get('/:roleId/view', requireSession, validateParams(roleIdParamSchema), roleController.getRoleForView);

export default router;
