export type BranchStatus = 'active' | 'inactive';

export interface Branch {
  id: string;
  organizationId: string;
  tenantId: string;
  branchEntityTypeId: string;
  entityNatureId: string | null;
  parentBranchId: string | null;
  branchName: string;
  branchCode: string;
  displayName: string | null;
  branchDescription: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isPrimaryBranch: boolean;
  branchStatus: BranchStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A branch row for the branch list page, with master names resolved for display. */
export interface BranchListItem {
  id: string;
  branchCode: string;
  branchName: string;
  displayName: string | null;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchEntityTypeName: string;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  contactPerson: string;
  mobileNumber: string;
  isPrimaryBranch: boolean;
  branchStatus: BranchStatus;
  createdAt: Date;
}

export interface BranchListFilters {
  search?: string;
  organizationId?: string;
  branchEntityTypeId?: string;
  countryCode?: string;
  stateId?: string;
  district?: string;
  branchStatus?: BranchStatus;
  isPrimaryBranch?: boolean;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const BRANCH_LIST_SORTABLE_COLUMNS = {
  branchCode: 'b.branch_code',
  branchName: 'b.branch_name',
  organizationName: 'o.organization_name',
  branchEntityTypeName: 'bet.master_name',
  city: 'b.city',
  branchStatus: 'b.branch_status',
  createdAt: 'b.created_at',
} as const;

export type BranchListSortColumn = keyof typeof BRANCH_LIST_SORTABLE_COLUMNS;

export interface BranchListQuery {
  filters: BranchListFilters;
  sortColumn: BranchListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface BranchListResult {
  items: BranchListItem[];
  totalCount: number;
}

export interface BranchSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
