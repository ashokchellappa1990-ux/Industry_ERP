import { purchaseInvoiceRepository } from './repositories/implementations/postgres-purchase-invoice.repository';
import { PurchaseInvoiceService } from './services/purchase-invoice.service';

export const purchaseInvoiceService = new PurchaseInvoiceService(purchaseInvoiceRepository);
