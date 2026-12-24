export interface ItemCategory {
  id: string;
  organizationId: string;
  tenantId: string;
  parentCategoryId: string | null;
  categoryName: string;
  categoryCode: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
