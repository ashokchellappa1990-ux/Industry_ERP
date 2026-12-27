/** An organization's live purchasing defaults consumed by the GRN screen - currently just the
 * Transit Pass enable flag and its per-kg rate. */
export interface PurchaseConfig {
  id: string;
  organizationId: string;
  enableTransitPass: boolean;
  transitPassRatePerKg: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdatePurchaseConfigRequest {
  organizationId: string;
  enableTransitPass: boolean;
  transitPassRatePerKg: number;
}
