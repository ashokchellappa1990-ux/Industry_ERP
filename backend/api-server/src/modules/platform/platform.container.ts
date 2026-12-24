import { applicationSettingRepository } from './repositories/implementations/postgres-application-setting.repository';
import { commonMasterRepository } from './repositories/implementations/postgres-common-master.repository';
import { countryRepository } from './repositories/implementations/postgres-country.repository';
import { PlatformSettingsService } from './services/platform-settings.service';

export const platformSettingsService = new PlatformSettingsService(countryRepository, applicationSettingRepository, commonMasterRepository);
