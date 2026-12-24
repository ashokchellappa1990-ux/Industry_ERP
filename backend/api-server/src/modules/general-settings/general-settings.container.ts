import { generalSettingsRepository } from './repositories/implementations/postgres-general-settings.repository';
import { GeneralSettingsService } from './services/general-settings.service';

export const generalSettingsService = new GeneralSettingsService(generalSettingsRepository);
