import type { CommonMaster } from '../../models/common-master.model';

export interface CommonMasterRepository {
  findActiveByType(masterType: string, parentId?: string, countryCode?: string): Promise<CommonMaster[]>;
  findActiveById(id: string, masterType: string): Promise<CommonMaster | null>;
  findActiveByTypeAndCode(masterType: string, masterCode: string): Promise<CommonMaster | null>;
}
