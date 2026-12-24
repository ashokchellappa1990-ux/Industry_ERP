import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateParams, validateQuery } from '../../../core/validators/validate-request';
import * as refNumberSettingController from '../controllers/ref-number-setting.controller';
import {
  refNumberSettingIdParamSchema,
  refNumberSettingListQuerySchema,
  updateRefNumberSettingSchema,
} from '../validators/ref-number-setting.validators';

const router = Router();

/**
 * @openapi
 * /ref-number-settings:
 *   get:
 *     tags: [RefNumberSetting]
 *     summary: List one organization's reference-number prefix/format settings, one row per transaction type
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Reference number settings retrieved successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: Organization not found or not accessible
 *       422:
 *         description: Request validation failed
 */
router.get('/', requireSession, validateQuery(refNumberSettingListQuerySchema), refNumberSettingController.listSettings);

/**
 * @openapi
 * /ref-number-settings/{id}:
 *   put:
 *     tags: [RefNumberSetting]
 *     summary: Update one transaction type's prefix/separator/width/financial-year-reset settings
 *     description: transactionCode/transactionName/nextNumber are not editable - the counter itself is maintained only by document creation.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Reference number setting updated successfully
 *       401:
 *         description: Authentication is required
 *       403:
 *         description: Permission denied
 *       404:
 *         description: Reference number setting not found
 *       422:
 *         description: Request validation failed
 */
router.put(
  '/:id',
  requireSession,
  validateParams(refNumberSettingIdParamSchema),
  validateBody(updateRefNumberSettingSchema),
  refNumberSettingController.updateSettings,
);

export default router;
