import { platformSettingsService } from '../platform/platform.container';
import { branchRepository } from './repositories/implementations/postgres-branch.repository';
import { BranchService } from './services/branch.service';

export const branchService = new BranchService(branchRepository, platformSettingsService);
