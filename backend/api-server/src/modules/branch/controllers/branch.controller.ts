import type { Request, Response } from 'express';
import { authorizationService } from '../../../core/authorization/authorization.service';
import { ForbiddenError } from '../../../core/exceptions/app-error';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { branchService } from '../branch.container';
import { branchRepository } from '../repositories/implementations/postgres-branch.repository';
import type { BranchListRequestQuery, CreateBranchRequestBody, UpdateBranchRequestBody, UpdateBranchStatusRequestBody } from '../validators/branch.validators';

export const listBranches = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as BranchListRequestQuery;

  const result = await branchService.listBranches(userId, {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchEntityTypeId: query.branchEntityTypeId,
      countryCode: query.countryCode,
      stateId: query.stateId,
      district: query.district,
      branchStatus: query.branchStatus,
      isPrimaryBranch: query.isPrimaryBranch,
      createdAtFrom: query.createdAtFrom,
      createdAtTo: query.createdAtTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  });

  sendSuccess(res, result, 'Branches retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const summary = await branchService.getSummaryCounts(userId);

  sendSuccess(res, { summary }, 'Branch summary retrieved successfully');
});

export const createBranch = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateBranchRequestBody;

  const { item: branch, warnings } = await branchService.createBranch(userId, body);

  sendSuccess(res, { branch }, 'Branch created successfully', 201, warnings.length > 0 ? { warnings } : null);
});

export const updateBranch = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateBranchRequestBody;

  const { item: branch, warnings } = await branchService.updateBranch(req.params.branchId, userId, body);

  sendSuccess(res, { branch }, 'Branch updated successfully', 200, warnings.length > 0 ? { warnings } : null);
});

export const updateBranchStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateBranchStatusRequestBody;

  const branch = await branchService.updateBranchStatus(req.params.branchId, userId, body.branchStatus);

  sendSuccess(res, { branch }, 'Branch status updated successfully');
});

export const getBranchForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const branch = await branchService.getBranchForEdit(req.params.branchId, userId);

  sendSuccess(res, { branch }, branch ? 'Branch retrieved successfully' : 'Branch not found', branch ? 200 : 404);
});

export const getBranchForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const branch = await branchService.getBranchForView(req.params.branchId, userId);

  sendSuccess(res, { branch }, branch ? 'Branch retrieved successfully' : 'Branch not found', branch ? 200 : 404);
});

export const listParentBranchOptions = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const organizationId = req.query.organizationId as string;
  const excludeBranchId = req.query.excludeBranchId as string | undefined;

  if (!(await authorizationService.hasAnyPermission(userId, 'BRANCH', 'VIEW'))) {
    throw new ForbiddenError();
  }

  const branches = await branchRepository.findActiveByOrganizationIdExcludingSelf(organizationId, excludeBranchId);

  sendSuccess(res, { branches }, 'Parent branch options retrieved successfully');
});
