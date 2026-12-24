import type { ResetFrequency, YearMonthFormat } from '../models/ref-number-setting.model';

export interface UpdateRefNumberSettingInput {
  organizationId: string;
  prefix: string;
  separator: string;
  yearMonthFormat: YearMonthFormat;
  resetFrequency: ResetFrequency;
  numberWidth: number;
  isActive: boolean;
}
