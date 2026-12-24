import type { Tenant } from './tenant.model';

export type OrganizationStatus = 'active' | 'inactive';

export interface Organization {
  id: string;
  tenantId: string;
  organizationCode: string;
  organizationName: string;
  displayName: string | null;
  businessDescription: string | null;
  website: string | null;
  logoFileName: string | null;
  logoMimeType: string | null;
  logoSizeBytes: number | null;
  organizationTypeId: string;
  industryTypeId: string;
  entityNatureId: string | null;
  countryCode: string;
  baseCurrencyCode: string;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  languageCode: string;
  organizationStatus: OrganizationStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Organization with its classification/country master names resolved, for display (e.g. the dashboard). */
export interface OrganizationSummary {
  id: string;
  organizationCode: string;
  organizationName: string;
  displayName: string | null;
  organizationTypeName: string;
  industryTypeName: string;
  countryName: string;
  businessEmail: string;
  mobileNumber: string;
  organizationStatus: OrganizationStatus;
  createdAt: Date;
  hasLogo: boolean;
}

/** An organization row for the organizations list page - the summary plus the extra fields the
 * list's hover-preview and expanded-row detail show. */
export interface OrganizationListItem extends OrganizationSummary {
  businessDescription: string | null;
  website: string | null;
  primaryContactPerson: string;
  city: string | null;
  stateName: string | null;
}

/** A branch row as shown nested under its organization on the Organization Hierarchy page -
 * just enough to identify it and link out to Branch Management, not the full branch detail. */
export interface OrganizationHierarchyBranch {
  id: string;
  branchCode: string;
  branchName: string;
  branchEntityTypeName: string;
  isPrimaryBranch: boolean;
  branchStatus: 'active' | 'inactive';
}

export interface OrganizationHierarchyItem extends OrganizationSummary {
  branches: OrganizationHierarchyBranch[];
}

export interface OrganizationHierarchy {
  tenant: Tenant | null;
  organizations: OrganizationHierarchyItem[];
}
