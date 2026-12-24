import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const ENTRY_TYPES = ['DISPATCH', 'RAW_MATERIAL'] as const;
const TRANSPORT_MODES = ['ROAD', 'RAIL', 'AIR', 'COURIER', 'OWN_VEHICLE', 'THIRD_PARTY'] as const;
const DISPATCH_TYPES = ['CUSTOMER_DISPATCH', 'STOCK_TRANSFER', 'PURCHASE_RETURN', 'PRODUCTION_TRANSFER', 'JOB_WORK', 'OTHERS'] as const;
const GATE_ENTRY_STATUSES = ['WAITING', 'INSIDE_FACTORY', 'LOADING', 'COMPLETED', 'EXITED'] as const;
const GATE_ENTRY_ACTIONS = ['move-inside', 'start-loading', 'complete', 'exit'] as const;

const gateEntryItemSchema = z.object({
  itemId: idField('item'),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative').optional(),
  uomId: idField('unit of measure').optional(),
});

const baseGateEntrySchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch'),
  entryType: z.enum(ENTRY_TYPES, { required_error: 'Entry type is required' }),
  gateEntryNo: z.string().trim().max(40, 'Gate entry no. must be at most 40 characters long').optional(),
  entryDateTime: z.string().datetime({ offset: true }).optional(),
  securityOfficer: z.string().trim().max(150).optional(),
  vehicleId: idField('vehicle'),
  vehicleTypeId: idField('vehicle type').optional(),
  transportCompanyId: idField('transport company').optional(),
  transportMode: z.enum(TRANSPORT_MODES).optional(),
  trailerNumber: z.string().trim().max(40).optional(),
  containerNumber: z.string().trim().max(40).optional(),
  dispatchType: z.enum(DISPATCH_TYPES).optional(),
  customerId: idField('customer').optional(),
  deliveryAddress: z.string().trim().max(400).optional(),
  supplierId: idField('supplier').optional(),
  itemCategoryId: idField('item category').optional(),
  driverName: z.string().trim().max(150).optional(),
  driverMobile: z.string().trim().max(20).optional(),
  driverLicenseNo: z.string().trim().max(30).optional(),
  helperName: z.string().trim().max(150).optional(),
  helperMobile: z.string().trim().max(20).optional(),
  vehicleCapacity: z.coerce.number().min(0).optional(),
  expectedLoadWeight: z.coerce.number().min(0).optional(),
  sealNumber: z.string().trim().max(40).optional(),
  gpsAvailable: z.boolean().optional(),
  purpose: z.string().trim().max(200).optional(),
  expectedExitTime: z.string().datetime({ offset: true }).optional(),
  loadingBay: z.string().trim().max(100).optional(),
  remarks: z.string().trim().max(500).optional(),
  currencyMasterId: idField('currency').optional(),
  items: z.array(gateEntryItemSchema).max(200).optional(),
});

export const createGateEntrySchema = baseGateEntrySchema;
export type CreateGateEntryRequestBody = z.infer<typeof createGateEntrySchema>;

export const updateGateEntrySchema = baseGateEntrySchema.and(z.object({ gateEntryStatus: z.enum(GATE_ENTRY_STATUSES).optional() }));
export type UpdateGateEntryRequestBody = z.infer<typeof updateGateEntrySchema>;

export const gateEntryIdParamSchema = z.object({
  gateEntryId: z.string().regex(/^\d+$/, 'A valid gate entry id is required'),
});

export const gateEntryListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  entryType: z.enum(ENTRY_TYPES).optional(),
  gateEntryStatus: z.enum(GATE_ENTRY_STATUSES).optional(),
  entryDateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  entryDateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['gateEntryNo', 'entryDateTime', 'vehicleNo', 'gateEntryStatus', 'createdAt']).default('entryDateTime'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type GateEntryListRequestQuery = z.infer<typeof gateEntryListQuerySchema>;

export const gateEntrySummaryQuerySchema = z.object({
  entryType: z.enum(ENTRY_TYPES).optional(),
});

export type GateEntrySummaryRequestQuery = z.infer<typeof gateEntrySummaryQuerySchema>;

export const gateEntryStatusActionSchema = z.object({
  action: z.enum(GATE_ENTRY_ACTIONS, { required_error: 'A valid action is required' }),
  remarks: z.string().trim().max(500).optional(),
});

export type GateEntryStatusActionRequestBody = z.infer<typeof gateEntryStatusActionSchema>;
