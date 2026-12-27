import type { GrnFreightPaidBy, GrnPaymentStatus, GrnSourceType, GrnStatus } from '../models/grn.model';

export interface GrnItemInput {
  itemId: string;
  quantity: number;
  uomId?: string;
  purchaseRate: number;
  taxPercent?: number;
}

export interface CreateGrnInput {
  organizationId: string;
  branchId: string;
  sourceType: GrnSourceType;
  gateEntryId?: string;
  grnNo?: string;
  grnDate?: string;
  supplierId: string;
  warehouseId?: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  supplierPoNo?: string;
  supplierInvoiceValue?: number;
  vehicleId?: string;
  transportCompanyId?: string;
  lrDocketNo?: string;
  ewayBillNo?: string;
  freightAmount?: number;
  freightPaidBy?: GrnFreightPaidBy;
  transitPassRefNo?: string;
  transitPassQty?: number;
  transitPassValue?: number;
  paymentStatus?: GrnPaymentStatus;
  amountPaid?: number;
  paymentMode?: string;
  paymentReference?: string;
  paymentDate?: string;
  paymentTerms?: string;
  creditDays?: number;
  paymentDueDate?: string;
  otherCharges?: number;
  roundOff?: number;
  notes?: string;
  items: GrnItemInput[];
}

export type UpdateGrnInput = CreateGrnInput;

export interface GrnEditItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uomId: string | null;
  uomCode: string | null;
  purchaseRate: number;
  taxPercent: number;
  lineAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export interface GrnEditDetail {
  id: string;
  organizationId: string;
  branchId: string;
  sourceType: GrnSourceType;
  gateEntryId: string | null;
  grnNo: string;
  grnDate: Date;
  supplierId: string;
  warehouseId: string | null;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: Date | null;
  supplierPoNo: string | null;
  supplierInvoiceValue: number | null;
  weightSlipRefNumber: string | null;
  tareWeight: number | null;
  grossWeight: number | null;
  netWeight: number | null;
  netWeightAsPerBill: number | null;
  vehicleId: string | null;
  transportCompanyId: string | null;
  lrDocketNo: string | null;
  ewayBillNo: string | null;
  freightAmount: number;
  freightPaidBy: GrnFreightPaidBy | null;
  transitPassRefNo: string | null;
  transitPassQty: number | null;
  transitPassValue: number | null;
  paymentStatus: GrnPaymentStatus;
  amountPaid: number;
  paymentMode: string | null;
  paymentReference: string | null;
  paymentDate: Date | null;
  paymentTerms: string | null;
  creditDays: number | null;
  paymentDueDate: Date | null;
  subtotalAmount: number;
  taxAmount: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  notes: string | null;
  grnStatus: GrnStatus;
  items: GrnEditItem[];
}

export interface GrnAuditEntry {
  id: string;
  action: string;
  previousStatus: GrnStatus | null;
  newStatus: GrnStatus | null;
  performedByName: string | null;
  performedAt: Date;
  remarks: string | null;
}

export interface GrnViewDetail extends GrnEditDetail {
  organizationName: string;
  organizationCode: string;
  branchName: string;
  supplierName: string;
  supplierGstin: string | null;
  supplierContactPerson: string | null;
  supplierContactMobile: string | null;
  warehouseName: string | null;
  gateEntryNo: string | null;
  vehicleNo: string | null;
  transportCompanyName: string | null;
  invoiceValueMismatch: boolean;
  balancePayable: number;
  auditHistory: GrnAuditEntry[];
  createdAt: Date;
  updatedAt: Date;
}
