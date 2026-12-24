export const CommonMasterQueries = {
  findActiveByType: `
    SELECT id, master_type, master_code, master_name, description, parent_id, country_code, display_order, is_default, metadata
    FROM common_masters
    WHERE master_type = $1
      AND is_active = TRUE
      AND ($2::bigint IS NULL OR parent_id = $2::bigint)
      AND ($3::varchar IS NULL OR country_code = $3::varchar)
    ORDER BY display_order ASC, master_name ASC
  `,
  findActiveById: `
    SELECT id, master_type, master_code, master_name, description, parent_id, country_code, display_order, is_default, metadata
    FROM common_masters
    WHERE id = $1
      AND master_type = $2
      AND is_active = TRUE
  `,
  findActiveByTypeAndCode: `
    SELECT id, master_type, master_code, master_name, description, parent_id, country_code, display_order, is_default, metadata
    FROM common_masters
    WHERE master_type = $1
      AND master_code = $2
      AND is_active = TRUE
  `,
} as const;
