export const OrganizationQueries = {
  create: `
    INSERT INTO organizations (
      tenant_id, organization_code, organization_name, display_name, business_description, website,
      organization_type_id, industry_type_id, country_code, base_currency_code, timezone, date_format,
      number_format, language_code, entity_nature_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING id, tenant_id, organization_code, organization_name, display_name, business_description, website,
      logo_file_name, logo_mime_type, logo_size_bytes, organization_type_id, industry_type_id, entity_nature_id, country_code,
      base_currency_code, timezone, date_format, number_format, language_code, organization_status, created_at, updated_at
  `,
  findByUserId: `
    SELECT
      o.id, o.tenant_id, o.organization_code, o.organization_name, o.display_name, o.business_description, o.website,
      o.logo_file_name, o.logo_mime_type, o.logo_size_bytes, o.organization_type_id, o.industry_type_id, o.entity_nature_id, o.country_code,
      o.base_currency_code, o.timezone, o.date_format, o.number_format, o.language_code, o.organization_status, o.created_at, o.updated_at
    FROM user_organization_memberships uom
    JOIN organizations o ON o.id = uom.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
    ORDER BY uom.joined_at ASC
    LIMIT 1
  `,
  update: `
    UPDATE organizations
    SET organization_code = $2, organization_name = $3, display_name = $4, business_description = $5, website = $6,
      organization_type_id = $7, industry_type_id = $8, country_code = $9, base_currency_code = $10, timezone = $11,
      date_format = $12, number_format = $13, language_code = $14, organization_status = $15, entity_nature_id = $16,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, tenant_id, organization_code, organization_name, display_name, business_description, website,
      logo_file_name, logo_mime_type, logo_size_bytes, organization_type_id, industry_type_id, entity_nature_id, country_code,
      base_currency_code, timezone, date_format, number_format, language_code, organization_status, created_at, updated_at
  `,
  findLogoMetaByUserId: `
    SELECT o.id, o.logo_file_name, o.logo_mime_type
    FROM user_organization_memberships uom
    JOIN organizations o ON o.id = uom.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
    ORDER BY uom.joined_at ASC
    LIMIT 1
  `,
  updateLogo: `
    UPDATE organizations
    SET logo_file_name = $2, logo_mime_type = $3, logo_size_bytes = $4, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
  `,
  findSummaryByUserId: `
    SELECT
      o.id, o.organization_code, o.organization_name, o.display_name,
      otype.master_name AS organization_type_name,
      ind.master_name AS industry_type_name,
      c.name AS country_name,
      pc.email AS business_email, pc.mobile_number, o.organization_status, o.created_at,
      (o.logo_file_name IS NOT NULL) AS has_logo
    FROM user_organization_memberships uom
    JOIN organizations o ON o.id = uom.organization_id
    JOIN common_masters otype ON otype.id = o.organization_type_id
    JOIN common_masters ind ON ind.id = o.industry_type_id
    JOIN countries c ON c.iso2 = o.country_code
    JOIN contacts pc ON pc.organization_id = o.id AND pc.is_primary = true
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
    ORDER BY uom.joined_at ASC
    LIMIT 1
  `,
  findAllByUserId: `
    SELECT
      o.id, o.organization_code, o.organization_name, o.display_name,
      o.business_description, o.website, pc.contact_person AS primary_contact_person,
      otype.master_name AS organization_type_name,
      ind.master_name AS industry_type_name,
      c.name AS country_name,
      pc.email AS business_email, pc.mobile_number, o.organization_status, o.created_at,
      (o.logo_file_name IS NOT NULL) AS has_logo,
      addr.city AS city,
      state.master_name AS state_name
    FROM user_organization_memberships uom
    JOIN organizations o ON o.id = uom.organization_id
    JOIN common_masters otype ON otype.id = o.organization_type_id
    JOIN common_masters ind ON ind.id = o.industry_type_id
    JOIN countries c ON c.iso2 = o.country_code
    JOIN contacts pc ON pc.organization_id = o.id AND pc.is_primary = true
    LEFT JOIN addresses addr ON addr.organization_id = o.id AND addr.is_primary = true
    LEFT JOIN common_masters state ON state.id = addr.state_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
    ORDER BY uom.joined_at DESC
  `,
} as const;
