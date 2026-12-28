import { accountingRepository } from './repositories/implementations/postgres-accounting.repository';
import { AccountingService } from './services/accounting.service';

export const accountingService = new AccountingService(accountingRepository);
