import { refNumberSettingRepository } from './repositories/implementations/postgres-ref-number-setting.repository';
import { RefNumberSettingService } from './services/ref-number-setting.service';

export const refNumberSettingService = new RefNumberSettingService(refNumberSettingRepository);
