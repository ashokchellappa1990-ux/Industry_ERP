import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as itemController from '../controllers/item.controller';
import * as itemCategoryController from '../controllers/item-category.controller';
import { itemImageUpload } from '../middleware/item-image-upload.middleware';
import { createItemCategorySchema, itemCategoryListQuerySchema } from '../validators/item-category.validators';
import { createItemSchema, itemIdParamSchema, itemListQuerySchema, updateItemSchema, updateItemStatusSchema } from '../validators/item.validators';

const router = Router();

/**
 * @openapi
 * /items/categories:
 *   get:
 *     tags: [Item]
 *     summary: List an organization's item category/sub-category tree
 *     description: Returns a flat list (with parentCategoryId) for one organization the current user belongs to; the client builds the indented tree.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item categories retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/categories', requireSession, validateQuery(itemCategoryListQuerySchema), itemCategoryController.listItemCategories);

/**
 * @openapi
 * /items/categories:
 *   post:
 *     tags: [Item]
 *     summary: Create a new item category or sub-category
 *     description: Omitting parentCategoryId creates a top-level category; providing it creates a sub-category under that (must belong to the same organization).
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Item category created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: A category with this name already exists at this level
 *       422:
 *         description: Request validation failed
 */
router.post('/categories', requireSession, validateBody(createItemCategorySchema), itemCategoryController.createItemCategory);

/**
 * @openapi
 * /items:
 *   get:
 *     tags: [Item]
 *     summary: List items, scoped to organizations the current user belongs to
 *     description: Supports search, filtering (organization, branch, item type, category, scope, status), sorting via a fixed column allowlist, and pagination.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Items retrieved successfully
 *       401:
 *         description: Authentication is required
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(itemListQuerySchema), itemController.listItems);

/**
 * @openapi
 * /items/summary:
 *   get:
 *     tags: [Item]
 *     summary: Return total/active/inactive item counts for the current user's accessible organizations
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item summary retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/summary', requireSession, itemController.getSummaryCounts);

/**
 * @openapi
 * /items:
 *   post:
 *     tags: [Item]
 *     summary: Create a new item under an organization the current user belongs to
 *     description: The organization must be accessible to the authenticated user and active. An item may optionally be scoped to one specific branch of that organization; omitting branchId makes it available to the whole organization.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Item created successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       409:
 *         description: Item code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createItemSchema), itemController.createItem);

/**
 * @openapi
 * /items/{itemId}:
 *   put:
 *     tags: [Item]
 *     summary: Update an item
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found
 *       409:
 *         description: Item code already exists under the selected organization
 *       422:
 *         description: Request validation failed
 */
router.put('/:itemId', requireSession, validateParams(itemIdParamSchema), validateBody(updateItemSchema), itemController.updateItem);

/**
 * @openapi
 * /items/{itemId}/status:
 *   patch:
 *     tags: [Item]
 *     summary: Activate or deactivate an item
 *     description: An item cannot be activated while its parent organization is inactive.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item status updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found
 *       422:
 *         description: Request validation failed
 */
router.patch('/:itemId/status', requireSession, validateParams(itemIdParamSchema), validateBody(updateItemStatusSchema), itemController.updateItemStatus);

/**
 * @openapi
 * /items/{itemId}/edit:
 *   get:
 *     tags: [Item]
 *     summary: Return the full editable detail of an item
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item edit detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found
 */
router.get('/:itemId/edit', requireSession, validateParams(itemIdParamSchema), itemController.getItemForEdit);

/**
 * @openapi
 * /items/{itemId}/view:
 *   get:
 *     tags: [Item]
 *     summary: Return a fully name-resolved, read-only detail of an item
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Item view detail retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found
 */
router.get('/:itemId/view', requireSession, validateParams(itemIdParamSchema), itemController.getItemForView);

/**
 * @openapi
 * /items/{itemId}/image:
 *   post:
 *     tags: [Item]
 *     summary: Upload (or replace) an item's image
 *     description: Accepts multipart/form-data with a single 'image' field. Content is validated by its actual file signature (PNG, JPEG or WEBP), not by the client-supplied filename or Content-Type. Maximum 5 MB.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Image uploaded successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found
 *       422:
 *         description: Image validation failed
 */
router.post('/:itemId/image', requireSession, validateParams(itemIdParamSchema), itemImageUpload, itemController.uploadItemImage);

/**
 * @openapi
 * /items/{itemId}/image:
 *   get:
 *     tags: [Item]
 *     summary: Return an item's image
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: The image bytes
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Item not found, or no image has been uploaded yet
 */
router.get('/:itemId/image', requireSession, validateParams(itemIdParamSchema), itemController.getItemImage);

export default router;
