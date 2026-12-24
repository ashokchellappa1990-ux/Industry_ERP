import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { discountService } from '../discount.container';
import type {
  CreateDiscountRequestBody,
  DiscountListRequestQuery,
  UpdateDiscountRequestBody,
  UpdateDiscountStatusRequestBody,
} from '../validators/discount.validators';

export const listDiscounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as DiscountListRequestQuery;

  const result = await discountService.listDiscounts(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      discountScope: query.discountScope,
      customerId: query.customerId,
      itemId: query.itemId,
      discountStatus: query.discountStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Discounts retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await discountService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Discount summary retrieved successfully');
});

export const createDiscount = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateDiscountRequestBody;

  const discount = await discountService.createDiscount(userId, body);

  sendSuccess(res, { discount }, 'Discount created successfully', 201);
});

export const updateDiscount = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateDiscountRequestBody;

  const discount = await discountService.updateDiscount(req.params.discountId, userId, body);

  sendSuccess(res, { discount }, 'Discount updated successfully');
});

export const updateDiscountStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateDiscountStatusRequestBody;

  const discount = await discountService.updateDiscountStatus(req.params.discountId, userId, body.discountStatus);

  sendSuccess(res, { discount }, 'Discount status updated successfully');
});

export const getDiscountForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const discount = await discountService.getDiscountForEdit(req.params.discountId, userId);

  sendSuccess(res, { discount }, discount ? 'Discount retrieved successfully' : 'Discount not found', discount ? 200 : 404);
});

export const getDiscountForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const discount = await discountService.getDiscountForView(req.params.discountId, userId);

  sendSuccess(res, { discount }, discount ? 'Discount retrieved successfully' : 'Discount not found', discount ? 200 : 404);
});
