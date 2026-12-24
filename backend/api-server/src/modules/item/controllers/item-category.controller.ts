import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { itemCategoryService } from '../item.container';
import type { CreateItemCategoryRequestBody, ItemCategoryListRequestQuery } from '../validators/item-category.validators';

export const listItemCategories = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as ItemCategoryListRequestQuery;

  const categories = await itemCategoryService.listCategories(userId, query.organizationId);

  sendSuccess(res, { categories }, 'Item categories retrieved successfully');
});

export const createItemCategory = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateItemCategoryRequestBody;

  const category = await itemCategoryService.createCategory(userId, body);

  sendSuccess(res, { category }, 'Item category created successfully', 201);
});
