export const UserQueries = {
  findById: `
    SELECT
      id, username, email, mobile_number, full_name, account_status, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
    FROM users
    WHERE id = $1
    LIMIT 1
  `,

  findByEmail: `
    SELECT
      id, username, email, mobile_number, full_name, account_status, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
    FROM users
    WHERE email_normalized = LOWER(TRIM($1))
    LIMIT 1
  `,

  existsByUsername: `
    SELECT 1
    FROM users
    WHERE username_normalized = LOWER(TRIM($1))
    LIMIT 1
  `,

  create: `
    INSERT INTO users (username, email, mobile_number, full_name, account_status)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING
      id, username, email, mobile_number, full_name, account_status, email_verified_at,
      failed_login_attempts, locked_until, last_login_at, created_at, updated_at
  `,

  updateProfile: `
    UPDATE users
    SET full_name = $2, email = $3, mobile_number = $4, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING
      id, username, email, mobile_number, full_name, account_status, email_verified_at,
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
