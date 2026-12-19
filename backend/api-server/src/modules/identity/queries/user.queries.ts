export const UserQueries = {
  findById: `
    SELECT
      id, email, password_hash, full_name, is_active, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
    FROM users
    WHERE id = $1
    LIMIT 1
  `,

  findByEmail: `
    SELECT
      id, email, password_hash, full_name, is_active, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
    FROM users
    WHERE LOWER(email) = LOWER($1)
    LIMIT 1
  `,

  create: `
    INSERT INTO users (email, password_hash, full_name)
    VALUES ($1, $2, $3)
    RETURNING
      id, email, password_hash, full_name, is_active, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
  `,

  updateLoginSuccess: `
    UPDATE users
    SET failed_login_attempts = 0,
        locked_until = NULL,
        last_login_at = $2,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
  `,

  updateLoginFailure: `
    UPDATE users
    SET failed_login_attempts = $2,
        locked_until = $3,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
  `,
} as const;
