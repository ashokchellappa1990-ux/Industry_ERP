import { purchaseConfigRepository } from './repositories/implementations/postgres-purchase-config.repository';
import { PurchaseConfigService } from './services/purchase-config.service';

export const purchaseConfigService = new PurchaseConfigService(purchaseConfigRepository);
