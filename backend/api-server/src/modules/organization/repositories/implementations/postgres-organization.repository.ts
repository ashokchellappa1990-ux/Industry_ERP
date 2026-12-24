import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { Organization, OrganizationListItem, OrganizationStatus, OrganizationSummary } from '../../models/organization.model';
import type { OrganizationLogoMeta } from '../../models/organization-logo.model';
import { OrganizationQueries } from '../../queries/organization.queries';
import type { CreateOrganizationInput, UpdateOrganizationInput } from '../../types/organization.types';
import type { OrganizationRepository } from '../interfaces/organization.repository';

interface OrganizationRow {
  id: string;
  tenant_id: string;
  organization_code: string;
  organization_name: string;
  display_name: string | null;
  business_description: string | null;
  website: string | null;
  logo_file_name: string | null;
  logo_mime_type: string | null;
  logo_size_bytes: number | null;
  organization_type_id: string;
  industry_type_id: string;
  entity_nature_id: string | null;
  country_code: string;
  base_currency_code: string;
  timezone: string;
  date_format: string;
  number_format: string;
  language_code: string;
  organization_status: OrganizationStatus;
  created_at: Date;
  updated_at: Date;
}

interface OrganizationSummaryRow {
  id: string;
  organization_code: string;
  organization_name: string;
  display_name: string | null;
  organization_type_name: string;
  industry_type_name: string;
  country_name: string;
  business_email: string;
  mobile_number: string;
  organization_status: OrganizationStatus;
  created_at: Date;
  has_logo: boolean;
}

interface OrganizationListItemRow extends OrganizationSummaryRow {
  business_description: string | null;
  website: string | null;
  primary_contact_person: string;
  city: string | null;
  state_name: string | null;
}

function mapRowToOrganization(row: OrganizationRow): Organization {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    organizationCode: row.organization_code,
    organizationName: row.organization_name,
    displayName: row.display_name,
    businessDescription: row.business_description,
    website: row.website,
    logoFileName: row.logo_file_name,
    logoMimeType: row.logo_mime_type,
    logoSizeBytes: row.logo_size_bytes,
    organizationTypeId: row.organization_type_id,
    industryTypeId: row.industry_type_id,
    entityNatureId: row.entity_nature_id,
    countryCode: row.country_code,
    baseCurrencyCode: row.base_currency_code,
    timezone: row.timezone,
    dateFormat: row.date_format,
    numberFormat: row.number_format,
    languageCode: row.language_code,
    organizationStatus: row.organization_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToSummary(row: OrganizationSummaryRow): OrganizationSummary {
  return {
    id: row.id,
    organizationCode: row.organization_code,
    organizationName: row.organization_name,
    displayName: row.display_name,
    organizationTypeName: row.organization_type_name,
    industryTypeName: row.industry_type_name,
    countryName: row.country_name,
    businessEmail: row.business_email,
    mobileNumber: row.mobile_number,
    organizationStatus: row.organization_status,
    createdAt: row.created_at,
    hasLogo: row.has_logo,
  };
}

function mapRowToListItem(row: OrganizationListItemRow): OrganizationListItem {
  return {
    ...mapRowToSummary(row),
    businessDescription: row.business_description,
    website: row.website,
    primaryContactPerson: row.primary_contact_person,
    city: row.city,
    stateName: row.state_name,
  };
}

export class PostgresOrganizationRepository implements OrganizationRepository {
  constructor(private readonly db: DatabaseClient) {}

  async create(tenantId: string, input: CreateOrganizationInput): Promise<Organization> {
    const result = await this.db.query<OrganizationRow>(OrganizationQueries.create, [
      tenantId,
      input.organizationCode,
      input.organizationName,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.organizationTypeId,
      input.industryTypeId,
      input.countryCode,
      input.baseCurrencyCode,
      input.timezone,
      input.dateFormat,
      input.numberFormat,
      input.languageCode,
      input.entityNatureId ?? null,
    ]);
    return mapRowToOrganization(result.rows[0]);
  }

  // The caller (the service layer) is expected to have already resolved organizationStatus to a
  // concrete value - defaulting a genuinely missing one to 'active' here, rather than letting it
  // hit the column's NOT NULL constraint, since this column can never be left unset.
  async update(organizationId: string, input: UpdateOrganizationInput): Promise<Organization> {
    const result = await this.db.query<OrganizationRow>(OrganizationQueries.update, [
      organizationId,
      input.organizationCode,
      input.organizationName,
      input.displayName ?? null,
      input.businessDescription ?? null,
      input.website ?? null,
      input.organizationTypeId,
      input.industryTypeId,
      input.countryCode,
      input.baseCurrencyCode,
      input.timezone,
      input.dateFormat,
      input.numberFormat,
      input.languageCode,
      input.organizationStatus ?? 'active',
      input.entityNatureId ?? null,
    ]);
    return mapRowToOrganization(result.rows[0]);
  }

  async findByUserId(userId: string): Promise<Organization | null> {
    const result = await this.db.query<OrganizationRow>(OrganizationQueries.findByUserId, [userId]);
    return result.rows[0] ? mapRowToOrganization(result.rows[0]) : null;
  }

  async findSummaryByUserId(userId: string): Promise<OrganizationSummary | null> {
    const result = await this.db.query<OrganizationSummaryRow>(OrganizationQueries.findSummaryByUserId, [userId]);
    return result.rows[0] ? mapRowToSummary(result.rows[0]) : null;
  }

  async findAllByUserId(userId: string): Promise<OrganizationListItem[]> {
    const result = await this.db.query<OrganizationListItemRow>(OrganizationQueries.findAllByUserId, [userId]);
    return result.rows.map(mapRowToListItem);
  }

  async findLogoMetaByUserId(userId: string): Promise<OrganizationLogoMeta | null> {
    const result = await this.db.query<{ id: string; logo_file_name: string | null; logo_mime_type: string | null }>(
      OrganizationQueries.findLogoMetaByUserId,
      [userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { organizationId: row.id, logoFileName: row.logo_file_name, logoMimeType: row.logo_mime_type };
  }

  async updateLogo(organizationId: string, fileName: string, mimeType: string, sizeBytes: number): Promise<void> {
    await this.db.query(OrganizationQueries.updateLogo, [organizationId, fileName, mimeType, sizeBytes]);
  }
}

export const organizationRepository: OrganizationRepository = new PostgresOrganizationRepository(queryExecutor);
