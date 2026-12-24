import type { Request, Response } from 'express';
import { ValidationError } from '../../../core/exceptions/app-error';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { organizationLogoService, organizationSetupService } from '../organization.container';
import type { CreateOrganizationRequestBody, UpdateOrganizationRequestBody } from '../validators/organization.validators';

export const createOrganization = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as CreateOrganizationRequestBody;
  const userId = req.session.userId as string;

  const { item: organization, warnings } = await organizationSetupService.createOrganization(userId, {
    organizationName: body.organizationName,
    displayName: body.displayName,
    organizationCode: body.organizationCode,
    organizationTypeId: body.organizationTypeId,
    industryTypeId: body.industryTypeId,
    entityNatureId: body.entityNatureId,
    businessDescription: body.businessDescription,
    website: body.website,
    countryCode: body.countryCode,
    baseCurrencyCode: body.baseCurrencyCode,
    timezone: body.timezone,
    dateFormat: body.dateFormat,
    numberFormat: body.numberFormat,
    languageCode: body.languageCode,
    taxRegistrations: body.taxRegistrations,
    primaryContactPerson: body.primaryContactPerson,
    businessEmail: body.businessEmail,
    mobileNumber: body.mobileNumber,
    alternateContactNumber: body.alternateContactNumber,
    addresses: body.addresses,
    additionalContacts: body.additionalContacts,
  });

  sendSuccess(res, { organization }, 'Organization created successfully', 201, warnings.length > 0 ? { warnings } : null);
});

export const updateOrganization = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as UpdateOrganizationRequestBody;
  const userId = req.session.userId as string;

  const { item: organization, warnings } = await organizationSetupService.updateOrganization(userId, {
    organizationName: body.organizationName,
    displayName: body.displayName,
    organizationCode: body.organizationCode,
    organizationTypeId: body.organizationTypeId,
    industryTypeId: body.industryTypeId,
    entityNatureId: body.entityNatureId,
    businessDescription: body.businessDescription,
    website: body.website,
    countryCode: body.countryCode,
    baseCurrencyCode: body.baseCurrencyCode,
    timezone: body.timezone,
    dateFormat: body.dateFormat,
    numberFormat: body.numberFormat,
    languageCode: body.languageCode,
    taxRegistrations: body.taxRegistrations,
    primaryContactPerson: body.primaryContactPerson,
    businessEmail: body.businessEmail,
    mobileNumber: body.mobileNumber,
    alternateContactNumber: body.alternateContactNumber,
    addresses: body.addresses,
    additionalContacts: body.additionalContacts,
    organizationStatus: body.organizationStatus,
  });

  sendSuccess(res, { organization }, 'Organization updated successfully', 200, warnings.length > 0 ? { warnings } : null);
});

export const getOrganizationForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const organization = await organizationSetupService.getOrganizationForView(userId);

  sendSuccess(res, { organization }, organization ? 'Organization retrieved successfully' : 'No organization set up yet');
});

export const getOrganizationForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const organization = await organizationSetupService.getOrganizationForEdit(userId);

  sendSuccess(res, { organization }, organization ? 'Organization retrieved successfully' : 'No organization set up yet');
});

export const getCurrentOrganization = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const organization = await organizationSetupService.getCurrentOrganization(userId);

  sendSuccess(res, { organization }, organization ? 'Organization retrieved successfully' : 'No organization set up yet');
});

export const listOrganizations = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const organizations = await organizationSetupService.listOrganizations(userId);

  sendSuccess(res, { organizations }, 'Organizations retrieved successfully');
});

export const getOrganizationHierarchy = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const hierarchy = await organizationSetupService.getHierarchy(userId);

  sendSuccess(res, { hierarchy }, 'Organization hierarchy retrieved successfully');
});

export const uploadLogo = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  if (!req.file) {
    throw new ValidationError([{ field: 'logo', message: 'A logo file is required' }]);
  }

  await organizationLogoService.uploadLogo(userId, req.file.buffer);

  sendSuccess(res, null, 'Logo uploaded successfully');
});

export const getLogo = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const logo = await organizationLogoService.getLogo(userId);

  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  res.type(logo.mimeType);
  res.sendFile(logo.path);
});
