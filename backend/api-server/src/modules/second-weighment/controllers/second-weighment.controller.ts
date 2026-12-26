import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { secondWeighmentService } from '../second-weighment.container';
import type { SecondWeighmentListQuery } from '../models/second-weighment.model';
import type {
  CreateSecondWeighmentRequestBody,
  SecondWeighmentIdRequestParams,
  SecondWeighmentListRequestQuery,
  SecondWeighmentSummaryRequestQuery,
  UpdateSecondWeighmentRequestBody,
} from '../validators/second-weighment.validators';

function toListQuery(query: SecondWeighmentListRequestQuery): SecondWeighmentListQuery {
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
  const query = req.query as unknown as SecondWeighmentListRequestQuery;
  const result = await secondWeighmentService.listEligibleGateEntries(userId, toListQuery(query));
  sendSuccess(res, result, 'Eligible gate entries retrieved successfully');
});

export const listCompleted = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as SecondWeighmentListRequestQuery;
  const result = await secondWeighmentService.listCompleted(userId, toListQuery(query));
  sendSuccess(res, result, 'Completed second weighments retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as SecondWeighmentSummaryRequestQuery;
  const counts = await secondWeighmentService.getSummaryCounts(userId, query.entryType);
  sendSuccess(res, counts, 'Second weighment summary counts retrieved successfully');
});

export const createSecondWeighment = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateSecondWeighmentRequestBody;

  const secondWeighment = await secondWeighmentService.createSecondWeighment(userId, body);

  sendSuccess(res, { secondWeighment }, 'Second weighment recorded successfully', 201);
});

export const getSecondWeighmentDetail = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const { id } = req.params as unknown as SecondWeighmentIdRequestParams;

  const secondWeighment = await secondWeighmentService.getDetail(userId, id);

  sendSuccess(res, { secondWeighment }, 'Second weighment detail retrieved successfully');
});

export const updateSecondWeighment = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const { id } = req.params as unknown as SecondWeighmentIdRequestParams;
  const body = req.body as UpdateSecondWeighmentRequestBody;

  const secondWeighment = await secondWeighmentService.updateSecondWeighment(userId, id, body);

  sendSuccess(res, { secondWeighment }, 'Second weighment updated successfully');
});
