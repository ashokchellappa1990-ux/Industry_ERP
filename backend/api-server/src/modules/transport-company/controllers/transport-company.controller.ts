import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { transportCompanyService } from '../transport-company.container';
import type {
  CreateTransportCompanyRequestBody,
  TransportCompanyListRequestQuery,
  TransportCompanyOptionsRequestQuery,
  UpdateTransportCompanyRequestBody,
  UpdateTransportCompanyStatusRequestBody,
} from '../validators/transport-company.validators';

export const listTransportCompanies = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as TransportCompanyListRequestQuery;

  const result = await transportCompanyService.listTransportCompanies(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      transportCompanyStatus: query.transportCompanyStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Transport companies retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await transportCompanyService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Transport company summary retrieved successfully');
});

export const listTransportCompanyOptions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as TransportCompanyOptionsRequestQuery;

  const items = await transportCompanyService.listActiveOptionsForOrganization(query.organizationId, userId);

  sendSuccess(res, { items }, 'Transport company options retrieved successfully');
});

export const createTransportCompany = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateTransportCompanyRequestBody;

  const transportCompany = await transportCompanyService.createTransportCompany(userId, body);

  sendSuccess(res, { transportCompany }, 'Transport company created successfully', 201);
});

export const updateTransportCompany = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateTransportCompanyRequestBody;

  const transportCompany = await transportCompanyService.updateTransportCompany(req.params.transportCompanyId, userId, body);

  sendSuccess(res, { transportCompany }, 'Transport company updated successfully');
});

export const updateTransportCompanyStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateTransportCompanyStatusRequestBody;

  const transportCompany = await transportCompanyService.updateTransportCompanyStatus(req.params.transportCompanyId, userId, body.transportCompanyStatus);

  sendSuccess(res, { transportCompany }, 'Transport company status updated successfully');
});

export const getTransportCompanyForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const transportCompany = await transportCompanyService.getTransportCompanyForEdit(req.params.transportCompanyId, userId);

  sendSuccess(res, { transportCompany }, transportCompany ? 'Transport company retrieved successfully' : 'Transport company not found', transportCompany ? 200 : 404);
});

export const getTransportCompanyForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const transportCompany = await transportCompanyService.getTransportCompanyForView(req.params.transportCompanyId, userId);

  sendSuccess(res, { transportCompany }, transportCompany ? 'Transport company retrieved successfully' : 'Transport company not found', transportCompany ? 200 : 404);
});
