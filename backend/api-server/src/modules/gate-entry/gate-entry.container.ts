import { gateEntryRepository } from './repositories/implementations/postgres-gate-entry.repository';
import { GateEntryService } from './services/gate-entry.service';

export const gateEntryService = new GateEntryService(gateEntryRepository);
