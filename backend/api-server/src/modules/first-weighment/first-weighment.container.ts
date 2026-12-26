import { platformSettingsService } from '../platform/platform.container';
import { firstWeighmentRepository } from './repositories/implementations/postgres-first-weighment.repository';
import { FirstWeighmentService } from './services/first-weighment.service';

export const firstWeighmentService = new FirstWeighmentService(firstWeighmentRepository, platformSettingsService);
