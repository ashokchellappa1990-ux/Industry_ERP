export interface CommonMaster {
  id: string;
  masterType: string;
  masterCode: string;
  masterName: string;
  description: string | null;
  parentId: string | null;
  countryCode: string | null;
  displayOrder: number;
  isDefault: boolean;
  metadata: Record<string, unknown> | null;
}
