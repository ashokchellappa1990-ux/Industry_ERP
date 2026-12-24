import type { Request, Response } from 'express';
import { ValidationError } from '../../../core/exceptions/app-error';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { itemService } from '../item.container';
import type { CreateItemRequestBody, ItemListRequestQuery, UpdateItemRequestBody, UpdateItemStatusRequestBody } from '../validators/item.validators';

export const listItems = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as ItemListRequestQuery;

  const result = await itemService.listItems(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      itemTypeId: query.itemTypeId,
      itemCategoryId: query.itemCategoryId,
      itemScope: query.itemScope,
      itemStatus: query.itemStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Items retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await itemService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Item summary retrieved successfully');
});

export const createItem = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateItemRequestBody;

  const item = await itemService.createItem(userId, body);

  sendSuccess(res, { item }, 'Item created successfully', 201);
});

export const updateItem = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateItemRequestBody;

  const item = await itemService.updateItem(req.params.itemId, userId, body);

  sendSuccess(res, { item }, 'Item updated successfully');
});

export const updateItemStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateItemStatusRequestBody;

  const item = await itemService.updateItemStatus(req.params.itemId, userId, body.itemStatus);

  sendSuccess(res, { item }, 'Item status updated successfully');
});

export const getItemForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const item = await itemService.getItemForEdit(req.params.itemId, userId);

  sendSuccess(res, { item }, item ? 'Item retrieved successfully' : 'Item not found', item ? 200 : 404);
});

export const getItemForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const item = await itemService.getItemForView(req.params.itemId, userId);

  sendSuccess(res, { item }, item ? 'Item retrieved successfully' : 'Item not found', item ? 200 : 404);
});

export const uploadItemImage = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  if (!req.file) {
    throw new ValidationError([{ field: 'image', message: 'An image file is required' }]);
  }

  await itemService.uploadImage(req.params.itemId, userId, req.file.buffer);

  sendSuccess(res, null, 'Image uploaded successfully');
});

export const getItemImage = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const image = await itemService.getImage(req.params.itemId, userId);

  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  res.type(image.mimeType);
  res.sendFile(image.path);
});
