import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { userManagementService } from '../user-management.container';
import type {
  CreateUserRequestBody,
  UpdateUserRequestBody,
  UpdateUserStatusRequestBody,
  UserListRequestQuery,
} from '../validators/user-management.validators';

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as UserListRequestQuery;

  const result = await userManagementService.listUsers(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      roleId: query.roleId,
      userStatus: query.userStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Users retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await userManagementService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'User summary retrieved successfully');
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateUserRequestBody;

  const user = await userManagementService.createUser(userId, body);

  sendSuccess(res, { user }, 'User created successfully', 201);
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateUserRequestBody;

  const user = await userManagementService.updateUser(req.params.userId, userId, body);

  sendSuccess(res, { user }, 'User updated successfully');
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateUserStatusRequestBody;

  const user = await userManagementService.updateUserStatus(req.params.userId, userId, body.userStatus);

  sendSuccess(res, { user }, 'User status updated successfully');
});

export const getUserForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const user = await userManagementService.getUserForEdit(req.params.userId, userId);

  sendSuccess(res, { user }, user ? 'User retrieved successfully' : 'User not found', user ? 200 : 404);
});

export const getUserForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const user = await userManagementService.getUserForView(req.params.userId, userId);

  sendSuccess(res, { user }, user ? 'User retrieved successfully' : 'User not found', user ? 200 : 404);
});
