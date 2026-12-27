/** An organization's live purchasing defaults consumed by the GRN screen - currently just the
 * Transit Pass enable flag and its per-kg rate. One row per organization, lazily get-or-created
 * (see purchase-config.service.ts). */
export interface PurchaseConfig {
  id: string;
  organizationId: string;
  enableTransitPass: boolean;
  transitPassRatePerKg: string;
  createdAt: Date;
  updatedAt: Date;
}
