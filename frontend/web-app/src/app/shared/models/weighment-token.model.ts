/** The data needed to render the First/Second Weighment printable token, shared by both modules'
 * View pages so the template and print logic exist in exactly one place (AGENTS.md rule 6). */
export interface WeighmentTokenData {
  organizationName: string;
  itemName: string | null;
  tokenNo: string;
  refNo: string | null;
  entryDateTime: string;
  partyLabel: 'Supplier' | 'Customer';
  partyName: string | null;
  vehicleNo: string;
  emptyWeight: number | null;
  loadWeight: number | null;
  netWeight: number | null;
}
