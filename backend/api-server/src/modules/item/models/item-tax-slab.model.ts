/** One GST tax slab tier belonging to an item whose gstRateType is 'slab'. */
export interface ItemTaxSlab {
  id: string;
  itemId: string;
  minValue: string;
  maxValue: string | null;
  gstPercent: string;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}
