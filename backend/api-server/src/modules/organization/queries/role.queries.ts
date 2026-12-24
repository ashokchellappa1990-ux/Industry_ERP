export const RoleQueries = {
  findByCode: `
    SELECT id, role_code, role_name, description, is_system
    FROM roles
    WHERE role_code = $1
  `,
} as const;
