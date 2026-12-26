import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { firstWeighmentService } from '../first-weighment.container';
import type { FirstWeighmentListQuery } from '../models/first-weighment.model';
import type {
  CreateFirstWeighmentRequestBody,
  FirstWeighmentIdRequestParams,
  FirstWeighmentListRequestQuery,
  FirstWeighmentSummaryRequestQuery,
  UpdateFirstWeighmentRequestBody,
} from '../validators/first-weighment.validators';

function toListQuery(query: FirstWeighmentListRequestQuery): FirstWeighmentListQuery {
  return {
    filters: {
      entryType: query.entryType,
      search: query.search,
      arrivalFrom: query.arrivalFrom,
      arrivalTo: query.arrivalTo,
    },
    page: query.page,
    pageSize: query.pageSize,
  };
}

export const listEligibleGateEntries = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as FirstWeighmentListRequestQuery;

  const result = await firstWeighmentService.listEligibleGateEntries(userId, toListQuery(query));

  sendSuccess(res, result, 'Eligible gate entries retrieved successfully');
});

export const listCompleted = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as FirstWeighmentListRequestQuery;

  const result = await firstWeighmentService.listCompleted(userId, toListQuery(query));

  sendSuccess(res, result, 'Completed first weighments retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as FirstWeighmentSummaryRequestQuery;

  const counts = await firstWeighmentService.getSummaryCounts(userId, query.entryType);

  sendSuccess(res, counts, 'First weighment summary counts retrieved successfully');
});

export const createFirstWeighment = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateFirstWeighmentRequestBody;

  const firstWeighment = await firstWeighmentService.createFirstWeighment(userId, body);

  sendSuccess(res, { firstWeighment }, 'First weighment recorded successfully', 201);
});

export const getFirstWeighmentDetail = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const { id } = req.params as unknown as FirstWeighmentIdRequestParams;

  const firstWeighment = await firstWeighmentService.getDetail(userId, id);

  sendSuccess(res, { firstWeighment }, 'First weighment detail retrieved successfully');
});

export const updateFirstWeighment = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const { id } = req.params as unknown as FirstWeighmentIdRequestParams;
  const body = req.body as UpdateFirstWeighmentRequestBody;

  const firstWeighment = await firstWeighmentService.updateFirstWeighment(userId, id, body);

  sendSuccess(res, { firstWeighment }, 'First weighment updated successfully');
});
