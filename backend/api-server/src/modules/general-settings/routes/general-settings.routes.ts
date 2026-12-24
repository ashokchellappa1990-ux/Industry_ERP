import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateQuery } from '../../../core/validators/validate-request';
import * as generalSettingsController from '../controllers/general-settings.controller';
import { generalSettingsQuerySchema, updateGeneralSettingsSchema } from '../validators/general-settings.validators';

const router = Router();

/**
 * @openapi
 * /general-settings:
 *   get:
 *     tags: [GeneralSettings]
 *     summary: Return one organization's display/formatting defaults, creating them with sensible defaults on first access
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: General settings retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(generalSettingsQuerySchema), generalSettingsController.getSettings);

/**
 * @openapi
 * /general-settings:
 *   put:
 *     tags: [GeneralSettings]
 *     summary: Update one organization's display/formatting defaults
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: General settings updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.put('/', requireSession, validateBody(updateGeneralSettingsSchema), generalSettingsController.updateSettings);

export default router;
