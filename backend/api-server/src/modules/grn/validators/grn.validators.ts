import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const SOURCE_TYPES = ['MANUAL', 'GATE_ENTRY'] as const;
const GRN_STATUSES = ['DRAFT', 'POSTED', 'CANCELLED'] as const;
const PAYMENT_STATUSES = ['UNPAID', 'PARTIAL', 'PAID'] as const;
const PURCHASE_INVOICE_STATUSES = ['NOT_POSTED', 'POSTED', 'CANCELLED'] as const;
const FREIGHT_PAID_BY = ['SUPPLIER', 'SELF'] as const;
const GRN_ACTIONS = ['post', 'cancel'] as const;

const grnItemSchema = z.object({
  itemId: idField('item'),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative'),
  uomId: idField('unit of measure').optional(),
  purchaseRate: z.coerce.number().min(0, 'Purchase rate cannot be negative'),
  taxPercent: z.coerce.number().min(0).max(100).optional(),
});

const baseGrnSchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch'),
  sourceType: z.enum(SOURCE_TYPES, { required_error: 'Source type is required' }),
  gateEntryId: idField('gate entry').optional(),
  grnNo: z.string().trim().max(40, 'GRN no. must be at most 40 characters long').optional(),
  grnDate: z.string().datetime({ offset: true }).optional(),
  supplierId: idField('supplier'),
  warehouseId: idField('warehouse').optional(),
  supplierInvoiceNo: z.string().trim().max(60).optional(),
  supplierInvoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid supplier invoice date is required').optional(),
  supplierPoNo: z.string().trim().max(60).optional(),
  supplierInvoiceValue: z.coerce.number().min(0).optional(),
  vehicleId: idField('vehicle').optional(),
  transportCompanyId: idField('transport company').optional(),
  lrDocketNo: z.string().trim().max(60).optional(),
  ewayBillNo: z.string().trim().max(30).optional(),
  freightAmount: z.coerce.number().min(0).optional(),
  freightPaidBy: z.enum(FREIGHT_PAID_BY).optional(),
  transitPassRefNo: z.string().trim().max(60, 'Transit pass ref. no. must be at most 60 characters long').optional(),
  transitPassQty: z.coerce.number().min(0, 'Transit pass qty cannot be negative').optional(),
  transitPassValue: z.coerce.number().min(0, 'Transit pass value cannot be negative').optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  amountPaid: z.coerce.number().min(0).optional(),
  paymentMode: z.string().trim().max(30).optional(),
  paymentReference: z.string().trim().max(60).optional(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid payment date is required').optional(),
  paymentTerms: z.string().trim().max(100).optional(),
  creditDays: z.coerce.number().int().min(0).optional(),
  paymentDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid payment due date is required').optional(),
  otherCharges: z.coerce.number().min(0).optional(),
  roundOff: z.coerce.number().optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z.array(grnItemSchema).min(1, 'At least one item line is required').max(200),
});

export const createGrnSchema = baseGrnSchema;
export type CreateGrnRequestBody = z.infer<typeof createGrnSchema>;

export const updateGrnSchema = baseGrnSchema;
export type UpdateGrnRequestBody = z.infer<typeof updateGrnSchema>;

export const grnIdParamSchema = z.object({
  grnId: z.string().regex(/^\d+$/, 'A valid GRN id is required'),
});

export const grnListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  supplierId: z.string().regex(/^\d+$/).optional(),
  supplierName: z.string().trim().max(150).optional(),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  grnStatus: z.enum(GRN_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  purchaseInvoiceStatus: z.enum(PURCHASE_INVOICE_STATUSES).optional(),
  grnDateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  grnDateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['grnNo', 'grnDate', 'supplierName', 'grnStatus', 'grandTotal', 'createdAt']).default('grnDate'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type GrnListRequestQuery = z.infer<typeof grnListQuerySchema>;

export const grnEligibleGateEntryQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  supplierName: z.string().trim().max(150).optional(),
  sortColumn: z
    .enum(['gateEntryNo', 'entryDateTime', 'vehicleNo', 'supplierName', 'grossWeight', 'tareWeight', 'netWeight'])
    .default('entryDateTime'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type GrnEligibleGateEntryRequestQuery = z.infer<typeof grnEligibleGateEntryQuerySchema>;

export const grnStatusActionSchema = z.object({
  action: z.enum(GRN_ACTIONS, { required_error: 'A valid action is required' }),
  remarks: z.string().trim().max(500).optional(),
});

export type GrnStatusActionRequestBody = z.infer<typeof grnStatusActionSchema>;
