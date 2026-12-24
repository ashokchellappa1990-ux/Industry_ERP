import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { roleManagementService } from '../role-management.container';
import type {
  CreateRoleRequestBody,
  RoleListRequestQuery,
  RoleOptionsRequestQuery,
  UpdateRoleRequestBody,
  UpdateRoleStatusRequestBody,
} from '../validators/role.validators';

export const listRoles = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as RoleListRequestQuery;

  const result = await roleManagementService.listRoles(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      roleStatus: query.roleStatus,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Roles retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await roleManagementService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Role summary retrieved successfully');
});

export const getPermissionCatalog = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const catalog = await roleManagementService.getPermissionCatalog(userId);

  sendSuccess(res, { catalog }, 'Permission catalog retrieved successfully');
});

export const getMyPermissions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const organizationId = req.query.organizationId as string;

  const permissions = await roleManagementService.getMyPermissions(userId, organizationId);

  sendSuccess(res, { permissions }, 'My permissions retrieved successfully');
});

export const listRoleOptions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as RoleOptionsRequestQuery;

  const roles = await roleManagementService.listRoleOptions(userId, query.organizationId);

  sendSuccess(res, { roles }, 'Role options retrieved successfully');
});

export const createRole = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateRoleRequestBody;

  const role = await roleManagementService.createRole(userId, body);

  sendSuccess(res, { role }, 'Role created successfully', 201);
});

export const updateRole = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateRoleRequestBody;

  const role = await roleManagementService.updateRole(req.params.roleId, userId, body);

  sendSuccess(res, { role }, 'Role updated successfully');
});

export const updateRoleStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateRoleStatusRequestBody;

  const role = await roleManagementService.updateRoleStatus(req.params.roleId, userId, body.roleStatus);

  sendSuccess(res, { role }, 'Role status updated successfully');
});

export const getRoleForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const role = await roleManagementService.getRoleForEdit(req.params.roleId, userId);

  sendSuccess(res, { role }, role ? 'Role retrieved successfully' : 'Role not found', role ? 200 : 404);
});

export const getRoleForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const role = await roleManagementService.getRoleForView(req.params.roleId, userId);

  sendSuccess(res, { role }, role ? 'Role retrieved successfully' : 'Role not found', role ? 200 : 404);
});
