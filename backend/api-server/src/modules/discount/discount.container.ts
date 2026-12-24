import { platformSettingsService } from '../platform/platform.container';
import { discountRepository } from './repositories/implementations/postgres-discount.repository';
import { DiscountService } from './services/discount.service';

export const discountService = new DiscountService(discountRepository, platformSettingsService);
