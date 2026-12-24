import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { customerService } from '../customer.container';
import type { CreateCustomerRequestBody, CustomerListRequestQuery, UpdateCustomerRequestBody, UpdateCustomerStatusRequestBody } from '../validators/customer.validators';

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as CustomerListRequestQuery;

  const result = await customerService.listCustomers(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      customerTypeId: query.customerTypeId,
      countryCode: query.countryCode,
      stateId: query.stateId,
      customerScope: query.customerScope,
      customerStatus: query.customerStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Customers retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await customerService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Customer summary retrieved successfully');
});

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateCustomerRequestBody;

  const { item: customer, warnings } = await customerService.createCustomer(userId, body);

  sendSuccess(res, { customer }, 'Customer created successfully', 201, warnings.length > 0 ? { warnings } : null);
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateCustomerRequestBody;

  const { item: customer, warnings } = await customerService.updateCustomer(req.params.customerId, userId, body);

  sendSuccess(res, { customer }, 'Customer updated successfully', 200, warnings.length > 0 ? { warnings } : null);
});

export const updateCustomerStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateCustomerStatusRequestBody;

  const customer = await customerService.updateCustomerStatus(req.params.customerId, userId, body.customerStatus);

  sendSuccess(res, { customer }, 'Customer status updated successfully');
});

export const getCustomerForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const customer = await customerService.getCustomerForEdit(req.params.customerId, userId);

  sendSuccess(res, { customer }, customer ? 'Customer retrieved successfully' : 'Customer not found', customer ? 200 : 404);
});

export const getCustomerForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const customer = await customerService.getCustomerForView(req.params.customerId, userId);

  sendSuccess(res, { customer }, customer ? 'Customer retrieved successfully' : 'Customer not found', customer ? 200 : 404);
});
