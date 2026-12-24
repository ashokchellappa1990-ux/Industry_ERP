import { Router } from 'express';
import { validateQuery } from '../../../core/validators/validate-request';
import * as platformController from '../controllers/platform.controller';
import { mastersQuerySchema } from '../validators/platform.validators';

const router = Router();

/**
 * @openapi
 * /platform/countries:
 *   get:
 *     tags: [Platform]
 *     summary: List active countries (country master data) for the country-code selector
 *     responses:
 *       200:
 *         description: List of countries with ISO code and international dial code
 */
router.get('/countries', platformController.getCountries);

/**
 * @openapi
 * /platform/app-config:
 *   get:
 *     tags: [Platform]
 *     summary: Return application branding identity, developer/copyright attribution and theme colours
 *     description: Single source of truth for application name, tagline, developer attribution and theme colour tokens - loaded once and cached by the frontend. Read-only; there is no endpoint to modify these settings.
 *     responses:
 *       200:
 *         description: Application configuration (branding, attribution, theme)
 */
router.get('/app-config', platformController.getAppConfig);

/**
 * @openapi
 * /platform/masters:
 *   get:
 *     tags: [Platform]
 *     summary: List active common-master records of a given type, for dropdown population
 *     description: Backs every configuration-driven dropdown (industry type, organization type, state, tax type, currency, time zone, language, address type, tax registration status, date format, number format). Never hardcode these values in the frontend.
 *     parameters:
 *       - in: query
 *         name: type
 *         required: true
 *         schema:
 *           type: string
 *         description: master_type code, e.g. INDUSTRY_TYPE
 *       - in: query
 *         name: parentId
 *         schema:
 *           type: string
 *         description: Filter to records whose parent_id matches (e.g. states under a country record)
 *       - in: query
 *         name: countryCode
 *         schema:
 *           type: string
 *         description: Filter to records scoped to this ISO2 country code (e.g. tax types for IN)
 *     responses:
 *       200:
 *         description: List of active master records, sorted by display order
 *       422:
 *         description: Request validation failed
 */
router.get('/masters', validateQuery(mastersQuerySchema), platformController.getMasters);

export default router;
