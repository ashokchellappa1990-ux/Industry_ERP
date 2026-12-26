import { platformSettingsService } from '../platform/platform.container';
import { secondWeighmentRepository } from './repositories/implementations/postgres-second-weighment.repository';
import { SecondWeighmentService } from './services/second-weighment.service';

export const secondWeighmentService = new SecondWeighmentService(secondWeighmentRepository, platformSettingsService);
