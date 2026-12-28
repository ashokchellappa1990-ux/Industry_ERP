import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { queryExecutor } from '../../../core/database/query-executor/query-executor';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { gstinStateCode } from '../../../core/validators/indian-tax-id.validator';
import { accountingService } from '../../accounting/accounting.container';
import { ACCOUNT_DEFINITIONS } from '../../accounting/models/accounting.model';
import type { AccountCode, JournalEntryLineInput, JournalEntryLineWithAccountCode } from '../../accounting/models/accounting.model';
import { refNumberSettingService } from '../../ref-number-setting/ref-number-setting.container';
import type { PurchaseInvoiceJournalLine, PurchaseInvoicePreview, PurchaseInvoiceSummary } from '../models/purchase-invoice.model';
import { PostgresPurchaseInvoiceRepository } from '../repositories/implementations/postgres-purchase-invoice.repository';
import type { PurchaseInvoiceRepository } from '../repositories/interfaces/purchase-invoice.repository';
import type { CancelPurchaseInvoiceInput, GrnForPosting, GrnItemForPosting, GstSplitLine, PostPurchaseInvoiceInput } from '../types/purchase-invoice.types';

const PURCHASE_INVOICE_NO_CONFLICT_MESSAGE = 'This purchase invoice number is already in use for this organization';
const GRN_ALREADY_INVOICED_MESSAGE = 'This GRN already has a posted purchase invoice';
const DEFAULT_PURCHASE_INVOICE_PREFIX = 'PINV';
const PURCHASE_INVOICE_TRANSACTION_CODE = 'PURCHASE_INVOICE';
const PURCHASE_INVOICE_TRANSACTION_NAME = 'Purchase Invoice';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Splits one line's tax between CGST+SGST (intra-state) or IGST (inter-state), per the
 * invoice's single place-of-supply decision. The CGST/SGST amount split assigns any rounding
 * remainder to SGST so the two always sum back to exactly lineTaxAmount. */
function computeGstSplit(taxPercent: number, lineTaxAmount: number, isIntraState: boolean): GstSplitLine {
  if (!isIntraState) {
    return { cgstPercent: 0, cgstAmount: 0, sgstPercent: 0, sgstAmount: 0, igstPercent: taxPercent, igstAmount: lineTaxAmount };
  }
  const halfPercent = round2(taxPercent / 2);
  const cgstAmount = round2(lineTaxAmount / 2);
  return {
    cgstPercent: halfPercent,
    cgstAmount,
    sgstPercent: round2(taxPercent - halfPercent),
    sgstAmount: round2(lineTaxAmount - cgstAmount),
    igstPercent: 0,
    igstAmount: 0,
  };
}

function toJournalLine(line: JournalEntryLineWithAccountCode): PurchaseInvoiceJournalLine {
  const definition = ACCOUNT_DEFINITIONS[line.accountCode];
  return {
    accountCode: line.accountCode,
    accountNumber: definition.number,
    accountName: definition.name,
    debitAmount: line.debitAmount,
    creditAmount: line.creditAmount,
  };
}

function pushLineIfNonZero(lines: JournalEntryLineInput[], accountCode: AccountCode, amount: number, side: 'debit' | 'credit', supplierId?: string): void {
  if (amount === 0) return;
  lines.push({
    accountCode,
    debitAmount: side === 'debit' ? amount : 0,
    creditAmount: side === 'credit' ? amount : 0,
    supplierId: supplierId ?? null,
  });
}

/** Everything computed from a GRN before it's written - shared between the preview (read-only)
 * and the actual post (which also writes rows using this same plan), so the two can never drift. */
interface PurchaseInvoicePostingPlan {
  supplierGstin: string;
  recipientGstin: string;
  isIntraState: boolean;
  itemSplits: { item: GrnItemForPosting; split: GstSplitLine }[];
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  journalLines: JournalEntryLineInput[];
}

export class PurchaseInvoiceService {
  constructor(private readonly purchaseInvoiceRepository: PurchaseInvoiceRepository) {}

  async postPurchaseInvoice(userId: string, input: PostPurchaseInvoiceInput): Promise<PurchaseInvoiceSummary> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');

    const { grn } = await this.loadGrnForPostingOrThrow(organization.id, input.grnId);
    const plan = await this.buildPostingPlan(organization.id, grn);

    try {
      const purchaseInvoiceId = await withTransaction(async (db) => {
        const txRepository = new PostgresPurchaseInvoiceRepository(db);

        const purchaseInvoiceNo = await refNumberSettingService.getNextReferenceNumber(
          db,
          organization.id,
          userId,
          PURCHASE_INVOICE_TRANSACTION_CODE,
          PURCHASE_INVOICE_TRANSACTION_NAME,
          DEFAULT_PURCHASE_INVOICE_PREFIX,
        );

        const id = await txRepository.insert(
          {
            organizationId: organization.id,
            branchId: grn.branchId,
            grnId: grn.id,
            supplierId: grn.supplierId,
            purchaseInvoiceNo,
            supplierInvoiceNo: grn.supplierInvoiceNo,
            supplierInvoiceDate: grn.supplierInvoiceDate,
            subtotalAmount: grn.subtotalAmount,
            taxAmount: grn.taxAmount,
            cgstAmount: plan.cgstAmount,
            sgstAmount: plan.sgstAmount,
            igstAmount: plan.igstAmount,
            supplierGstin: plan.supplierGstin,
            recipientGstin: plan.recipientGstin,
            isIntraState: plan.isIntraState,
            otherCharges: grn.otherCharges,
            roundOff: grn.roundOff,
            grandTotal: grn.grandTotal,
            paymentDueDate: grn.paymentDueDate,
          },
          userId,
        );

        for (const { item, split } of plan.itemSplits) {
          await txRepository.insertItem({
            purchaseInvoiceId: id,
            grnItemId: item.id,
            itemId: item.itemId,
            quantity: item.quantity,
            uomId: item.uomId,
            purchaseRate: item.purchaseRate,
            lineAmount: item.lineAmount,
            taxPercent: item.taxPercent,
            cgstPercent: split.cgstPercent,
            cgstAmount: split.cgstAmount,
            sgstPercent: split.sgstPercent,
            sgstAmount: split.sgstAmount,
            igstPercent: split.igstPercent,
            igstAmount: split.igstAmount,
            lineTaxAmount: item.lineTaxAmount,
            lineTotal: item.lineTotal,
            lineOrder: item.lineOrder,
          });
        }

        const journalEntryId = await accountingService.postJournalEntry(
          db,
          organization.id,
          grn.branchId,
          {
            sourceModule: PURCHASE_INVOICE_TRANSACTION_CODE,
            sourceReferenceId: id,
            referenceNo: purchaseInvoiceNo,
            narration: `Purchase Invoice ${purchaseInvoiceNo} posted from GRN ${grn.id}`,
          },
          plan.journalLines,
          userId,
        );

        await txRepository.setJournalEntryId(id, journalEntryId, userId);
        await txRepository.insertAuditLog(id, 'POSTED', userId, null);
        return id;
      });

      const created = await this.purchaseInvoiceRepository.findByGrnId(input.grnId, organization.id);
      if (!created || created.id !== purchaseInvoiceId) {
        throw new Error('Purchase invoice was created but could not be re-read immediately afterwards');
      }
      return await this.withJournalLines(created);
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  /** A dry-run of postPurchaseInvoice - every validation and computation the real post performs,
   * but nothing is written and no purchase invoice number/sequence is consumed. Lets the user
   * review items/GST/payment/posting details before confirming. */
  async previewPurchaseInvoicePosting(userId: string, input: PostPurchaseInvoiceInput): Promise<PurchaseInvoicePreview> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');

    const { grn } = await this.loadGrnForPostingOrThrow(organization.id, input.grnId);
    const plan = await this.buildPostingPlan(organization.id, grn);

    return {
      grnId: grn.id,
      supplierId: grn.supplierId,
      supplierName: grn.supplierName,
      supplierInvoiceNo: grn.supplierInvoiceNo,
      supplierInvoiceDate: grn.supplierInvoiceDate,
      paymentDueDate: grn.paymentDueDate,
      isIntraState: plan.isIntraState,
      supplierGstin: plan.supplierGstin,
      recipientGstin: plan.recipientGstin,
      subtotalAmount: round2(grn.subtotalAmount),
      freightAmount: round2(grn.freightAmount),
      otherCharges: round2(grn.otherCharges),
      roundOff: round2(grn.roundOff),
      taxAmount: round2(grn.taxAmount),
      cgstAmount: plan.cgstAmount,
      sgstAmount: plan.sgstAmount,
      igstAmount: plan.igstAmount,
      grandTotal: round2(grn.grandTotal),
      items: plan.itemSplits.map(({ item, split }) => ({
        itemId: item.itemId,
        itemCode: item.itemCode,
        itemName: item.itemName,
        quantity: item.quantity,
        uomCode: item.uomCode,
        purchaseRate: item.purchaseRate,
        lineAmount: item.lineAmount,
        taxPercent: item.taxPercent,
        cgstPercent: split.cgstPercent,
        cgstAmount: split.cgstAmount,
        sgstPercent: split.sgstPercent,
        sgstAmount: split.sgstAmount,
        igstPercent: split.igstPercent,
        igstAmount: split.igstAmount,
        lineTaxAmount: item.lineTaxAmount,
        lineTotal: item.lineTotal,
      })),
      journalLines: plan.journalLines.map((line) => ({
        accountCode: line.accountCode,
        accountName: ACCOUNT_DEFINITIONS[line.accountCode].name,
        debitAmount: line.debitAmount,
        creditAmount: line.creditAmount,
      })),
    };
  }

  /** Resolves journalEntryId/reversalJournalEntryId (read by the repository, never dereferenced
   * by it - AGENTS.md rule 5) into the actual posted/reversed lines via accountingService, the
   * only thing allowed to read journal_entry_lines. Runs outside any transaction (plain reads of
   * already-committed rows), so it's safe to call with the module-level queryExecutor. */
  private async withJournalLines(summary: PurchaseInvoiceSummary): Promise<PurchaseInvoiceSummary> {
    const journalLines = summary.journalEntryId
      ? (await accountingService.findJournalEntryLinesWithAccountCode(queryExecutor, summary.journalEntryId)).map(toJournalLine)
      : [];
    const reversalJournalLines = summary.reversalJournalEntryId
      ? (await accountingService.findJournalEntryLinesWithAccountCode(queryExecutor, summary.reversalJournalEntryId)).map(toJournalLine)
      : null;
    return { ...summary, journalLines, reversalJournalLines };
  }

  private async loadGrnForPostingOrThrow(organizationId: string, grnId: string): Promise<{ grn: GrnForPosting }> {
    const grn = await this.purchaseInvoiceRepository.findGrnForPosting(grnId, organizationId);
    if (!grn) {
      throw new NotFoundError('Goods receipt note not found or not accessible');
    }
    if (grn.grnStatus === 'CANCELLED') {
      throw new ValidationError([{ field: 'grnId', message: 'A cancelled GRN cannot be invoiced' }]);
    }

    const existing = await this.purchaseInvoiceRepository.findByGrnId(grnId, organizationId);
    if (existing) {
      throw new ConflictError(GRN_ALREADY_INVOICED_MESSAGE, [{ field: 'grnId', message: GRN_ALREADY_INVOICED_MESSAGE }]);
    }

    return { grn };
  }

  private async buildPostingPlan(organizationId: string, grn: GrnForPosting): Promise<PurchaseInvoicePostingPlan> {
    const supplierGstin = grn.supplierGstin;
    if (!supplierGstin) {
      const message = 'Supplier does not have a GST registration (GSTIN) on file in the Supplier master, so GST cannot be split and posted for this purchase invoice. Please add the supplier\'s GSTIN before posting.';
      throw new ValidationError([{ field: 'supplierId', message }]);
    }
    const recipientGstin = grn.branchGstin ?? grn.organizationGstin;
    if (!recipientGstin) {
      const message = 'Neither the receiving branch nor the organization has a GST registration (GSTIN) on file, so GST cannot be split and posted for this purchase invoice. Please add a GSTIN in Branch Management or Organization Setup before posting.';
      throw new ValidationError([{ field: 'branchId', message }]);
    }

    if (grn.supplierInvoiceNo) {
      const duplicate = await this.purchaseInvoiceRepository.findActiveBySupplierInvoiceNo(organizationId, grn.supplierId, grn.supplierInvoiceNo);
      if (duplicate) {
        const message = `A purchase invoice has already been posted for supplier invoice number '${grn.supplierInvoiceNo}' from this supplier (Purchase Invoice ${duplicate.purchaseInvoiceNo}). Please verify the supplier invoice number before posting again.`;
        throw new ConflictError(message, [{ field: 'supplierInvoiceNo', message }]);
      }
    }

    const isIntraState = gstinStateCode(supplierGstin) === gstinStateCode(recipientGstin);

    const grnItems = await this.purchaseInvoiceRepository.findGrnItemsForPosting(grn.id);
    const itemSplits = grnItems.map((item) => ({ item, split: computeGstSplit(item.taxPercent, item.lineTaxAmount, isIntraState) }));

    const cgstAmount = round2(itemSplits.reduce((sum, { split }) => sum + split.cgstAmount, 0));
    const sgstAmount = round2(itemSplits.reduce((sum, { split }) => sum + split.sgstAmount, 0));
    const igstAmount = round2(itemSplits.reduce((sum, { split }) => sum + split.igstAmount, 0));

    const journalLines: JournalEntryLineInput[] = [];
    pushLineIfNonZero(journalLines, 'PURCHASE_GRN_CLEARING', round2(grn.subtotalAmount), 'debit');
    pushLineIfNonZero(journalLines, 'FREIGHT_EXPENSE', round2(grn.freightAmount), 'debit');
    pushLineIfNonZero(journalLines, 'OTHER_CHARGES_EXPENSE', round2(grn.otherCharges), 'debit');
    if (grn.roundOff > 0) {
      pushLineIfNonZero(journalLines, 'ROUND_OFF', round2(grn.roundOff), 'debit');
    } else if (grn.roundOff < 0) {
      pushLineIfNonZero(journalLines, 'ROUND_OFF', round2(-grn.roundOff), 'credit');
    }
    pushLineIfNonZero(journalLines, 'CGST_INPUT_CREDIT', cgstAmount, 'debit');
    pushLineIfNonZero(journalLines, 'SGST_INPUT_CREDIT', sgstAmount, 'debit');
    pushLineIfNonZero(journalLines, 'IGST_INPUT_CREDIT', igstAmount, 'debit');
    pushLineIfNonZero(journalLines, 'ACCOUNTS_PAYABLE_TRADE_CREDITORS', round2(grn.grandTotal), 'credit', grn.supplierId);

    return { supplierGstin, recipientGstin, isIntraState, itemSplits, cgstAmount, sgstAmount, igstAmount, journalLines };
  }

  async cancelPurchaseInvoice(userId: string, purchaseInvoiceId: string, input: CancelPurchaseInvoiceInput): Promise<PurchaseInvoiceSummary> {
    const existing = await this.purchaseInvoiceRepository.findByIdForUser(purchaseInvoiceId, userId);
    if (!existing) {
      throw new NotFoundError('Purchase invoice not found');
    }
    await this.requirePermission(userId, existing.organizationId, 'EDIT');

    if (existing.invoiceStatus !== 'POSTED') {
      throw new ValidationError([{ field: 'invoiceStatus', message: 'Only a Posted purchase invoice can be cancelled' }]);
    }

    await withTransaction(async (db) => {
      const txRepository = new PostgresPurchaseInvoiceRepository(db);

      const originalLines = await accountingService.findJournalEntryLinesWithAccountCode(db, existing.journalEntryId);
      const reversalLines = originalLines.map((line) => ({
        accountCode: line.accountCode,
        debitAmount: line.creditAmount,
        creditAmount: line.debitAmount,
        supplierId: line.supplierId,
        description: line.description,
      }));

      const reversalJournalEntryId = await accountingService.postJournalEntry(
        db,
        existing.organizationId,
        existing.branchId,
        {
          sourceModule: PURCHASE_INVOICE_TRANSACTION_CODE,
          sourceReferenceId: existing.id,
          referenceNo: existing.purchaseInvoiceNo,
          narration: `Reversal of Purchase Invoice ${existing.purchaseInvoiceNo}`,
          isReversal: true,
          reversesJournalEntryId: existing.journalEntryId,
        },
        reversalLines,
        userId,
      );

      await txRepository.updateStatusCancelled(existing.id, reversalJournalEntryId, userId, input.remarks ?? null);
      await txRepository.insertAuditLog(existing.id, 'CANCELLED', userId, input.remarks ?? null);
    });

    const updated = await this.purchaseInvoiceRepository.findByGrnId(existing.grnId, existing.organizationId);
    if (!updated) {
      throw new Error('Purchase invoice was cancelled but could not be re-read immediately afterwards');
    }
    return await this.withJournalLines(updated);
  }

  async getPurchaseInvoiceByGrnId(grnId: string, userId: string, organizationId: string): Promise<PurchaseInvoiceSummary | null> {
    const organization = await this.requireAccessibleActiveOrganization(organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'VIEW');
    const summary = await this.purchaseInvoiceRepository.findByGrnId(grnId, organization.id);
    return summary ? await this.withJournalLines(summary) : null;
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'PURCHASE_INVOICE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.purchaseInvoiceRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new purchase invoices' }]);
    }
    return organization;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_purchase_invoices_org_invoice_no') {
      throw new ConflictError(PURCHASE_INVOICE_NO_CONFLICT_MESSAGE, [{ field: 'purchaseInvoiceNo', message: PURCHASE_INVOICE_NO_CONFLICT_MESSAGE }]);
    }
    if (error.constraint === 'uq_purchase_invoices_grn') {
      throw new ConflictError(GRN_ALREADY_INVOICED_MESSAGE, [{ field: 'grnId', message: GRN_ALREADY_INVOICED_MESSAGE }]);
    }
    if (error.constraint === 'uq_purchase_invoices_supplier_invoice_no') {
      const message = 'A purchase invoice has already been posted for this supplier invoice number from this supplier. Please verify the supplier invoice number before posting again.';
      throw new ConflictError(message, [{ field: 'supplierInvoiceNo', message }]);
    }
  }
}
