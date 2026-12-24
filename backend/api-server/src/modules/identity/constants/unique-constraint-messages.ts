/** Maps a `users` unique-constraint violation to the field/message pair the caller should
 * surface - shared by every service that can create a user row (self-service registration and
 * admin-initiated user creation alike), so both paths report the same wording. */
export const USER_UNIQUE_CONSTRAINT_MESSAGES: Record<string, { field: string; message: string }> = {
  uq_users_username_normalized: { field: 'username', message: 'This username is already taken' },
  uq_users_email_normalized: { field: 'email', message: 'An account with this email already exists' },
  uq_users_mobile_number: { field: 'mobileNumber', message: 'An account with this mobile number already exists' },
};
