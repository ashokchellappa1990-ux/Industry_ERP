export const UserCredentialQueries = {
  findByUserId: `
    SELECT id, user_id, password_hash, password_changed_at, must_change_password, created_at, updated_at
    FROM user_credentials
    WHERE user_id = $1
    LIMIT 1
  `,

  create: `
    INSERT INTO user_credentials (user_id, password_hash, password_changed_at, must_change_password)
    VALUES ($1, $2, CURRENT_TIMESTAMP, $3)
    RETURNING id, user_id, password_hash, password_changed_at, must_change_password, created_at, updated_at
  `,

  updatePassword: `
    UPDATE user_credentials
    SET password_hash = $2, password_changed_at = CURRENT_TIMESTAMP, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = $1
    RETURNING id, user_id, password_hash, password_changed_at, must_change_password, created_at, updated_at
  `,
} as const;
