import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { refNumberSettingService } from '../../ref-number-setting/ref-number-setting.container';
import {
  type GrnActionInput,
  type GrnEligibleGateEntry,
  type GrnEligibleGateEntrySortColumn,
  type GrnListItem,
  type GrnListQuery,
  type GrnListResult,
  type GrnPaymentStatus,
  type GrnSourceType,
  type GrnStatus,
  type GrnSummaryCounts,
} from '../models/grn.model';
import { PostgresGrnRepository } from '../repositories/implementations/postgres-grn.repository';
import type { GrnRepository, VehicleDetailForGrn } from '../repositories/interfaces/grn.repository';
import type { CreateGrnInput, GrnEditDetail, GrnItemInput, GrnViewDetail, UpdateGrnInput } from '../types/grn.types';

const GRN_NO_CONFLICT_MESSAGE = 'This GRN number is already in use for this organization';
const GATE_ENTRY_ALREADY_USED_MESSAGE = 'This gate entry has already been used for another GRN';
const DEFAULT_GRN_PREFIX = 'GRN';
const GRN_TRANSACTION_CODE = 'GOODS_RECEIPT_NOTE';
const GRN_TRANSACTION_NAME = 'Goods Receipt Note';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function inferPaymentStatus(amountPaid: number, grandTotal: number): GrnPaymentStatus {
  if (amountPaid <= 0) return 'UNPAID';
  if (amountPaid >= grandTotal) return 'PAID';
  return 'PARTIAL';
}

interface ResolvedLine {
  itemId: string;
  quantity: number;
  uomId: string | null;
  purchaseRate: number;
  taxPercent: number;
  lineAmount: number;
  lineTaxAmount: number;
  lineTotal: number;
}

export class GrnService {
  constructor(private readonly grnRepository: GrnRepository) {}

  async listGrns(userId: string, query: GrnListQuery): Promise<GrnListResult> {
    await this.requireAnyViewPermission(userId);
    return this.grnRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<GrnSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.grnRepository.summaryCounts(userId);
  }

  async listEligibleGateEntries(
    userId: string,
    search: string | null,
    supplierName: string | null,
    sortColumn: GrnEligibleGateEntrySortColumn,
    sortDirection: 'asc' | 'desc',
    page: number,
    pageSize: number,
  ): Promise<{ items: GrnEligibleGateEntry[]; totalCount: number }> {
    await this.requireAnyCreatePermission(userId);
    return this.grnRepository.listEligibleGateEntries(userId, search, supplierName, sortColumn, sortDirection, page, pageSize);
  }

  async createGrn(userId: string, input: CreateGrnInput): Promise<GrnListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');

    await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    await this.requireWarehouseWhenApplicable(input.warehouseId, input.sourceType, organization.id);

    if (input.sourceType === 'GATE_ENTRY' && !input.gateEntryId) {
      throw new ValidationError([{ field: 'gateEntryId', message: 'A gate entry is required when creating a GRN from a gate entry' }]);
    }
    if (input.sourceType === 'MANUAL' && input.gateEntryId) {
      throw new ValidationError([{ field: 'gateEntryId', message: 'A manual GRN cannot be linked to a gate entry' }]);
    }

    let supplierId = input.supplierId;
    let vehicleId = input.vehicleId ?? null;
    let transportCompanyId = input.transportCompanyId ?? null;
    let weightSlipRefNumber: string | null = null;
    let tareWeight: number | null = null;
    let grossWeight: number | null = null;
    let netWeight: number | null = null;
    let netWeightAsPerBill: number | null = null;
    let items: GrnItemInput[] = input.items;

    if (input.sourceType === 'GATE_ENTRY') {
      const eligible = await this.grnRepository.findEligibleGateEntryById(input.gateEntryId as string, userId);
      if (!eligible) {
        throw new NotFoundError('Gate entry not found, not eligible for a GRN, or already used for a GRN');
      }
      if (!eligible.supplierId) {
        throw new ValidationError([{ field: 'gateEntryId', message: 'This gate entry has no supplier recorded and cannot be used to create a GRN' }]);
      }
      if (!eligible.itemId) {
        throw new ValidationError([{ field: 'gateEntryId', message: 'This gate entry has no item recorded at weighment and cannot be used to create a GRN' }]);
      }

      const userLine = input.items[0];
      if (!userLine || typeof userLine.purchaseRate !== 'number') {
        throw new ValidationError([{ field: 'items', message: 'A purchase rate is required for the weighed item' }]);
      }

      supplierId = eligible.supplierId;
      vehicleId = eligible.vehicleId;
      transportCompanyId = eligible.transportCompanyId;
      weightSlipRefNumber = eligible.weightSlipRefNumber;
      tareWeight = eligible.tareWeight;
      grossWeight = eligible.grossWeight;
      netWeight = eligible.netWeight;
      netWeightAsPerBill = eligible.netWeightAsPerBill;
      // Item qty is the supplier's own weighment slip figure (net_weight_as_per_bill), not the
      // weighbridge's second weighment (net_weight) - the slip is what the supplier bills against,
      // the weighbridge reading is kept alongside it only as a reconciliation reference for the user.
      items = [{ itemId: eligible.itemId, quantity: eligible.netWeightAsPerBill ?? eligible.netWeight ?? eligible.grossWeight ?? 0, purchaseRate: userLine.purchaseRate }];
    }

    await this.requireValidSupplier(supplierId, organization.id, 'supplierId');

    let vehicle: VehicleDetailForGrn | null = null;
    if (vehicleId) {
      vehicle = await this.requireValidVehicle(vehicleId, organization.id, 'vehicleId');
      if (!transportCompanyId) transportCompanyId = vehicle.transportCompanyId;
    }
    if (transportCompanyId) {
      await this.requireValidTransportCompany(transportCompanyId, organization.id, 'transportCompanyId');
    }

    let freightAmount = input.freightAmount ?? 0;
    let freightPaidBy = input.freightPaidBy ?? null;
    if (vehicle?.ownerType === 'Own') {
      freightAmount = 0;
      freightPaidBy = null;
    }

    const lines = await this.resolveItemLines(items, organization.id, input.sourceType === 'GATE_ENTRY');
    const subtotalAmount = round2(lines.reduce((sum, line) => sum + line.lineAmount, 0));
    const taxAmount = round2(lines.reduce((sum, line) => sum + line.lineTaxAmount, 0));
    const otherCharges = input.otherCharges ?? 0;
    const roundOff = input.roundOff ?? 0;
    const grandTotal = round2(subtotalAmount + taxAmount + freightAmount + otherCharges + roundOff);
    const amountPaid = input.amountPaid ?? 0;
    const paymentStatus = input.paymentStatus ?? inferPaymentStatus(amountPaid, grandTotal);

    try {
      const grnId = await withTransaction(async (db) => {
        const txRepository = new PostgresGrnRepository(db);

        const grnNo = input.grnNo?.trim()
          ? input.grnNo.trim()
          : await refNumberSettingService.getNextReferenceNumber(db, organization.id, userId, GRN_TRANSACTION_CODE, GRN_TRANSACTION_NAME, DEFAULT_GRN_PREFIX);

        const id = await txRepository.insert(
          {
            organizationId: organization.id,
            branchId: input.branchId,
            sourceType: input.sourceType,
            gateEntryId: input.sourceType === 'GATE_ENTRY' ? (input.gateEntryId as string) : null,
            grnNo,
            grnDate: input.grnDate ?? new Date().toISOString(),
            supplierId,
            warehouseId: input.warehouseId ?? null,
            supplierInvoiceNo: input.supplierInvoiceNo ?? null,
            supplierInvoiceDate: input.supplierInvoiceDate ?? null,
            supplierPoNo: input.supplierPoNo ?? null,
            supplierInvoiceValue: input.supplierInvoiceValue ?? null,
            weightSlipRefNumber,
            tareWeight,
            grossWeight,
            netWeight,
            netWeightAsPerBill,
            vehicleId,
            transportCompanyId,
            lrDocketNo: input.lrDocketNo ?? null,
            ewayBillNo: input.ewayBillNo ?? null,
            freightAmount,
            freightPaidBy,
            transitPassRefNo: input.transitPassRefNo ?? null,
            transitPassQty: input.transitPassQty ?? null,
            transitPassValue: input.transitPassValue ?? null,
            paymentStatus,
            amountPaid,
            paymentMode: input.paymentMode ?? null,
            paymentReference: input.paymentReference ?? null,
            paymentDate: input.paymentDate ?? null,
            paymentTerms: input.paymentTerms ?? null,
            creditDays: input.creditDays ?? null,
            paymentDueDate: input.paymentDueDate ?? null,
            subtotalAmount,
            taxAmount,
            otherCharges,
            roundOff,
            grandTotal,
            notes: input.notes ?? null,
            grnStatus: 'DRAFT',
          },
          userId,
        );

        await txRepository.replaceItems(id, lines);
        await txRepository.insertAuditLog(id, 'CREATED', null, 'DRAFT', userId, null);
        return id;
      });

      const created = await this.grnRepository.findListItemById(grnId, organization.id);
      if (!created) {
        throw new Error('Goods receipt note was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateGrn(grnId: string, userId: string, input: UpdateGrnInput): Promise<GrnListItem> {
    const existing = await this.requireEditableGrn(grnId, userId);

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');

    if (input.organizationId !== existing.organizationId) {
      throw new ValidationError([{ field: 'organizationId', message: 'The organization cannot be changed after creation' }]);
    }
    if (existing.grnStatus !== 'DRAFT') {
      throw new ValidationError([{ field: 'grnStatus', message: 'Only a Draft GRN can be edited' }]);
    }
    if (input.sourceType !== existing.sourceType) {
      throw new ValidationError([{ field: 'sourceType', message: 'The source type cannot be changed after creation' }]);
    }

    await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    await this.requireWarehouseWhenApplicable(input.warehouseId, input.sourceType, organization.id);

    let supplierId = input.supplierId;
    let vehicleId = input.vehicleId ?? null;
    let transportCompanyId = input.transportCompanyId ?? null;
    let items = input.items;

    if (existing.sourceType === 'GATE_ENTRY') {
      // Weighment-derived data never changes on edit - supplier/vehicle/weights are carried over
      // from the original gate entry, and the single item line cannot be swapped for another item.
      supplierId = existing.supplierId;
      vehicleId = existing.vehicleId;
      transportCompanyId = existing.transportCompanyId;
      const existingLine = existing.items[0];
      if (items.length !== 1 || !existingLine || items[0]?.itemId !== existingLine.itemId) {
        throw new ValidationError([{ field: 'items', message: 'The weighed item on a gate-entry-sourced GRN cannot be changed' }]);
      }
      items = [{ itemId: existingLine.itemId, quantity: existingLine.quantity, purchaseRate: items[0]?.purchaseRate ?? existingLine.purchaseRate }];
    }

    await this.requireValidSupplier(supplierId, organization.id, 'supplierId');

    let vehicle: VehicleDetailForGrn | null = null;
    if (vehicleId) {
      vehicle = await this.requireValidVehicle(vehicleId, organization.id, 'vehicleId');
      if (!transportCompanyId) transportCompanyId = vehicle.transportCompanyId;
    }
    if (transportCompanyId) {
      await this.requireValidTransportCompany(transportCompanyId, organization.id, 'transportCompanyId');
    }

    let freightAmount = input.freightAmount ?? 0;
    let freightPaidBy = input.freightPaidBy ?? null;
    if (vehicle?.ownerType === 'Own') {
      freightAmount = 0;
      freightPaidBy = null;
    }

    const lines = await this.resolveItemLines(items, organization.id, existing.sourceType === 'GATE_ENTRY');
    const subtotalAmount = round2(lines.reduce((sum, line) => sum + line.lineAmount, 0));
    const taxAmount = round2(lines.reduce((sum, line) => sum + line.lineTaxAmount, 0));
    const otherCharges = input.otherCharges ?? 0;
    const roundOff = input.roundOff ?? 0;
    const grandTotal = round2(subtotalAmount + taxAmount + freightAmount + otherCharges + roundOff);
    const amountPaid = input.amountPaid ?? 0;
    const paymentStatus = input.paymentStatus ?? inferPaymentStatus(amountPaid, grandTotal);

    await withTransaction(async (db) => {
      const txRepository = new PostgresGrnRepository(db);

      await txRepository.update(
        grnId,
        organization.id,
        {
          branchId: input.branchId,
          supplierId,
          warehouseId: input.warehouseId ?? null,
          supplierInvoiceNo: input.supplierInvoiceNo ?? null,
          supplierInvoiceDate: input.supplierInvoiceDate ?? null,
          supplierPoNo: input.supplierPoNo ?? null,
          supplierInvoiceValue: input.supplierInvoiceValue ?? null,
          vehicleId,
          transportCompanyId,
          lrDocketNo: input.lrDocketNo ?? null,
          ewayBillNo: input.ewayBillNo ?? null,
          freightAmount,
          freightPaidBy,
          transitPassRefNo: input.transitPassRefNo ?? null,
          transitPassQty: input.transitPassQty ?? null,
          transitPassValue: input.transitPassValue ?? null,
          paymentStatus,
          amountPaid,
          paymentMode: input.paymentMode ?? null,
          paymentReference: input.paymentReference ?? null,
          paymentDate: input.paymentDate ?? null,
          paymentTerms: input.paymentTerms ?? null,
          creditDays: input.creditDays ?? null,
          paymentDueDate: input.paymentDueDate ?? null,
          subtotalAmount,
          taxAmount,
          otherCharges,
          roundOff,
          grandTotal,
          notes: input.notes ?? null,
        },
        userId,
      );
      await txRepository.replaceItems(grnId, lines);
      await txRepository.insertAuditLog(grnId, 'UPDATED', existing.grnStatus, existing.grnStatus, userId, null);
    });

    const updated = await this.grnRepository.findListItemById(grnId, organization.id);
    if (!updated) {
      throw new Error('Goods receipt note was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async transitionStatus(grnId: string, userId: string, action: GrnActionInput, remarks?: string): Promise<GrnListItem> {
    const statusCheck = await this.grnRepository.findStatusCheckById(grnId);
    if (!statusCheck) {
      throw new NotFoundError('Goods receipt note not found');
    }
    await this.requirePermission(userId, statusCheck.organizationId, 'EDIT');

    let newStatus: GrnStatus;
    let auditAction: string;
    if (action === 'post') {
      if (statusCheck.grnStatus !== 'DRAFT') {
        throw new ValidationError([{ field: 'grnStatus', message: `This GRN is currently "${statusCheck.grnStatus}" and can only be posted from Draft` }]);
      }
      newStatus = 'POSTED';
      auditAction = 'POSTED';
    } else {
      if (statusCheck.grnStatus === 'CANCELLED') {
        throw new ValidationError([{ field: 'grnStatus', message: 'This GRN is already cancelled' }]);
      }
      newStatus = 'CANCELLED';
      auditAction = 'CANCELLED';
    }

    await withTransaction(async (db) => {
      const txRepository = new PostgresGrnRepository(db);
      await txRepository.updateStatus(grnId, statusCheck.organizationId, newStatus, userId);
      await txRepository.insertAuditLog(grnId, auditAction, statusCheck.grnStatus, newStatus, userId, remarks ?? null);
    });

    const updated = await this.grnRepository.findListItemById(grnId, statusCheck.organizationId);
    if (!updated) {
      throw new Error('Goods receipt note status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getGrnForEdit(grnId: string, userId: string): Promise<GrnEditDetail | null> {
    const detail = await this.grnRepository.findEditDetailByIdForUser(grnId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  async getGrnForView(grnId: string, userId: string): Promise<GrnViewDetail | null> {
    const detail = await this.grnRepository.findViewDetailByIdForUser(grnId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  private async resolveItemLines(items: GrnItemInput[], organizationId: string, isGateEntrySourced: boolean): Promise<ResolvedLine[]> {
    const lines: ResolvedLine[] = [];
    for (const item of items) {
      const itemDetail = await this.requireValidItem(item.itemId, organizationId, 'items');
      const uomId = item.uomId ?? itemDetail.baseUomId;
      const taxPercent = isGateEntrySourced ? (itemDetail.gstRatePercent ?? 0) : (item.taxPercent ?? itemDetail.gstRatePercent ?? 0);
      // quantity is stored/entered in Kg; Rate (PP) is a per-Ton purchase rate, so convert before multiplying.
      const lineAmount = round2((item.quantity / 1000) * item.purchaseRate);
      const lineTaxAmount = round2((lineAmount * taxPercent) / 100);
      const lineTotal = round2(lineAmount + lineTaxAmount);
      lines.push({ itemId: item.itemId, quantity: item.quantity, uomId, purchaseRate: item.purchaseRate, taxPercent, lineAmount, lineTaxAmount, lineTotal });
    }
    return lines;
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'GOODS_RECEIPT_NOTE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'GOODS_RECEIPT_NOTE', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyCreatePermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'GOODS_RECEIPT_NOTE', 'CREATE'))) {
      throw new ForbiddenError();
    }
  }

  private async requireEditableGrn(grnId: string, userId: string): Promise<GrnEditDetail> {
    const existing = await this.grnRepository.findEditDetailByIdForUser(grnId, userId);
    if (!existing) {
      throw new NotFoundError('Goods receipt note not found');
    }
    return existing;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.grnRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new goods receipt notes' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<void> {
    const branch = await this.grnRepository.findBranchScopeCheckById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
  }

  // A warehouse is only meaningful when one was actually resolved - a gate-entry-sourced GRN's
  // storage location is branch-scoped and only optionally belongs to a warehouse (see
  // storage_locations.warehouse_id), so it must never be forced to have one. A manual GRN has no
  // such weighment to derive a location from, so it still must name a warehouse explicitly.
  private async requireWarehouseWhenApplicable(warehouseId: string | undefined, sourceType: GrnSourceType, organizationId: string): Promise<void> {
    if (!warehouseId) {
      if (sourceType === 'MANUAL') {
        throw new ValidationError([{ field: 'warehouseId', message: 'A warehouse is required for a manual GRN' }]);
      }
      return;
    }

    const warehouse = await this.grnRepository.findWarehouseScopeCheckById(warehouseId);
    if (!warehouse || warehouse.organizationId !== organizationId) {
      throw new ValidationError([{ field: 'warehouseId', message: 'Selected warehouse does not belong to the selected organization' }]);
    }
    if (warehouse.status !== 'active') {
      throw new ValidationError([{ field: 'warehouseId', message: 'Selected warehouse is inactive' }]);
    }
  }

  private async requireValidSupplier(supplierId: string, organizationId: string, field: string): Promise<void> {
    const supplier = await this.grnRepository.findSupplierScopeCheckById(supplierId);
    if (!supplier || supplier.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected supplier does not belong to the selected organization' }]);
    }
    if (supplier.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected supplier is inactive' }]);
    }
  }

  private async requireValidVehicle(vehicleId: string, organizationId: string, field: string): Promise<VehicleDetailForGrn> {
    const vehicle = await this.grnRepository.findVehicleDetailForGrn(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected vehicle does not belong to the selected organization' }]);
    }
    if (vehicle.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected vehicle is inactive' }]);
    }
    return vehicle;
  }

  private async requireValidTransportCompany(transportCompanyId: string, organizationId: string, field: string): Promise<void> {
    const transportCompany = await this.grnRepository.findTransportCompanyScopeCheckById(transportCompanyId);
    if (!transportCompany || transportCompany.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected transport company does not belong to the selected organization' }]);
    }
    if (transportCompany.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected transport company is inactive' }]);
    }
  }

  private async requireValidItem(itemId: string, organizationId: string, field: string) {
    const item = await this.grnRepository.findItemDetailForGrn(itemId);
    if (!item || item.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'One or more selected items do not belong to the selected organization' }]);
    }
    if (item.itemStatus !== 'active') {
      throw new ValidationError([{ field, message: 'One or more selected items are inactive' }]);
    }
    return item;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_grns_org_grn_no') {
      throw new ConflictError(GRN_NO_CONFLICT_MESSAGE, [{ field: 'grnNo', message: GRN_NO_CONFLICT_MESSAGE }]);
    }
    if (error.constraint === 'uq_grns_gate_entry') {
      throw new ConflictError(GATE_ENTRY_ALREADY_USED_MESSAGE, [{ field: 'gateEntryId', message: GATE_ENTRY_ALREADY_USED_MESSAGE }]);
    }
  }
}
