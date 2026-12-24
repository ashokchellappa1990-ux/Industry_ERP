export interface ApplicationSettingRow {
  settingKey: string;
  settingValue: string;
  dataType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'JSON';
}

export interface ApplicationSettingRepository {
  findAllActive(): Promise<ApplicationSettingRow[]>;
}
