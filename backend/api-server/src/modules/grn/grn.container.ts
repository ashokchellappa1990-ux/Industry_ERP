import { grnRepository } from './repositories/implementations/postgres-grn.repository';
import { GrnService } from './services/grn.service';

export const grnService = new GrnService(grnRepository);
