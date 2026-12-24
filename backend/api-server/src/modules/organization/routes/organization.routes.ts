import { Router } from 'express';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody } from '../../../core/validators/validate-request';
import * as organizationController from '../controllers/organization.controller';
import { logoUpload } from '../middleware/logo-upload.middleware';
import { createOrganizationSchema, updateOrganizationSchema } from '../validators/organization.validators';

const router = Router();

/**
 * @openapi
 * /organizations:
 *   post:
 *     tags: [Organization]
 *     summary: Set up the organization (and its owning tenant) for the current user
 *     description: Creates one tenant and one organization in a single transaction, along with the submitted tax registrations, one or more addresses (the first submitted is the primary address), any additional contacts, and tenant/organization membership for the authenticated user. The authenticated user is derived from the server-side session - never from the request body.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Organization created successfully
 *       401:
 *         description: Authentication is required
 *       409:
 *         description: An organization has already been set up for this account
 *       422:
 *         description: Request validation failed
 */
router.post('/', requireSession, validateBody(createOrganizationSchema), organizationController.createOrganization);

/**
 * @openapi
 * /organizations:
 *   get:
 *     tags: [Organization]
 *     summary: List the organizations the current user belongs to
 *     description: Scoped strictly to the authenticated user's own active organization memberships - never accepts a tenant or organization id from the request.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organizations retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/', requireSession, organizationController.listOrganizations);

/**
 * @openapi
 * /organizations/hierarchy:
 *   get:
 *     tags: [Organization]
 *     summary: Return the current user's tenant, its organizations and each organization's branches
 *     description: Backs the read-only Organization Hierarchy page - scoped strictly to the authenticated user's own tenant and organization memberships, never accepts a tenant, organization or branch id from the request.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organization hierarchy retrieved successfully
 *       401:
 *         description: Authentication is required
 */
router.get('/hierarchy', requireSession, organizationController.getOrganizationHierarchy);

/**
 * @openapi
 * /organizations/current:
 *   put:
 *     tags: [Organization]
 *     summary: Update the current user's organization
 *     description: Updates the organization owned by the authenticated user's own membership - the organization id is derived from the session, never accepted from the request body. Tax registrations, addresses and additional contacts are replaced in full with the submitted arrays, in the same transaction as the organization update.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organization updated successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: No organization has been set up for this account yet
 *       409:
 *         description: Organization code already in use
 *       422:
 *         description: Request validation failed
 */
router.put('/current', requireSession, validateBody(updateOrganizationSchema), organizationController.updateOrganization);

/**
 * @openapi
 * /organizations/current/edit:
 *   get:
 *     tags: [Organization]
 *     summary: Return the full editable detail of the current user's organization
 *     description: Includes every field and child collection (tax registrations, addresses, additional contacts) needed to pre-fill the organization setup form for editing.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organization edit detail (or null if none has been set up yet)
 *       401:
 *         description: Authentication is required
 */
router.get('/current/edit', requireSession, organizationController.getOrganizationForEdit);

/**
 * @openapi
 * /organizations/current/view:
 *   get:
 *     tags: [Organization]
 *     summary: Return a fully name-resolved, read-only detail of the current user's organization
 *     description: Every master id/code (organization type, industry, country, currency, timezone, tax types, states, etc.) is resolved to its display name server-side, so the frontend never needs to load master lists just to render the view.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organization view detail (or null if none has been set up yet)
 *       401:
 *         description: Authentication is required
 */
router.get('/current/view', requireSession, organizationController.getOrganizationForView);

/**
 * @openapi
 * /organizations/current:
 *   get:
 *     tags: [Organization]
 *     summary: Return the current user's organization, if one has been set up
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Organization (or null if none has been set up yet)
 *       401:
 *         description: Authentication is required
 */
router.get('/current', requireSession, organizationController.getCurrentOrganization);

/**
 * @openapi
 * /organizations/current/logo:
 *   post:
 *     tags: [Organization]
 *     summary: Upload (or replace) the current user's organization logo
 *     description: Accepts multipart/form-data with a single 'logo' field. Content is validated by its actual file signature (PNG, JPEG or WEBP), not by the client-supplied filename or Content-Type. Maximum 5 MB.
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Logo uploaded successfully
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: No organization has been set up for this account yet
 *       422:
 *         description: File is missing, too large, or not a recognized image format
 */
router.post('/current/logo', requireSession, logoUpload, organizationController.uploadLogo);

/**
 * @openapi
 * /organizations/current/logo:
 *   get:
 *     tags: [Organization]
 *     summary: Return the current user's organization logo image
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: The logo image bytes
 *       401:
 *         description: Authentication is required
 *       404:
 *         description: No logo has been uploaded yet
 */
router.get('/current/logo', requireSession, organizationController.getLogo);

export default router;
