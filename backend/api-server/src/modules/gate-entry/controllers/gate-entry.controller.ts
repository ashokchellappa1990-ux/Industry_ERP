import type { Request, Response } from 'express';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { gateEntryService } from '../gate-entry.container';
import type { GateEntryListQuery } from '../models/gate-entry.model';
import type {
  CreateGateEntryRequestBody,
  GateEntryListRequestQuery,
  GateEntryStatusActionRequestBody,
  GateEntrySummaryRequestQuery,
  UpdateGateEntryRequestBody,
} from '../validators/gate-entry.validators';

function toListQuery(query: GateEntryListRequestQuery): GateEntryListQuery {
  return {
    filters: {
      search: query.search,
      organizationId: query.organizationId,
      branchId: query.branchId,
      entryType: query.entryType,
      gateEntryStatus: query.gateEntryStatus,
      entryDateFrom: query.entryDateFrom,
      entryDateTo: query.entryDateTo,
    },
    sortColumn: query.sortColumn,
    sortDirection: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export const listGateEntries = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as GateEntryListRequestQuery;

  const result = await gateEntryService.listGateEntries(userId, toListQuery(query));

  sendSuccess(res, result, 'Gate entries retrieved successfully');
});

export const getSummaryCounts = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const query = req.query as unknown as GateEntrySummaryRequestQuery;

  const counts = await gateEntryService.getSummaryCounts(userId, query.entryType);

  sendSuccess(res, counts, 'Gate entry summary counts retrieved successfully');
});

export const createGateEntry = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as CreateGateEntryRequestBody;

  const gateEntry = await gateEntryService.createGateEntry(userId, body);

  sendSuccess(res, { gateEntry }, 'Gate entry created successfully', 201);
});

export const updateGateEntry = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as UpdateGateEntryRequestBody;

  const gateEntry = await gateEntryService.updateGateEntry(req.params.gateEntryId, userId, body);

  sendSuccess(res, { gateEntry }, 'Gate entry updated successfully');
});

export const transitionGateEntryStatus = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as GateEntryStatusActionRequestBody;

  const gateEntry = await gateEntryService.transitionStatus(req.params.gateEntryId, userId, body.action, body.remarks);

  sendSuccess(res, { gateEntry }, 'Gate entry status updated successfully');
});

export const getGateEntryForEdit = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const gateEntry = await gateEntryService.getGateEntryForEdit(req.params.gateEntryId, userId);

  sendSuccess(res, { gateEntry }, gateEntry ? 'Gate entry retrieved successfully' : 'Gate entry not found', gateEntry ? 200 : 404);
});

export const getGateEntryForView = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;

  const gateEntry = await gateEntryService.getGateEntryForView(req.params.gateEntryId, userId);

  sendSuccess(res, { gateEntry }, gateEntry ? 'Gate entry retrieved successfully' : 'Gate entry not found', gateEntry ? 200 : 404);
});
