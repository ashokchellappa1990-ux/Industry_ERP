interface PgUniqueViolationError extends Error {
  code: '23505';
  constraint?: string;
}

export function isUniqueViolation(error: unknown): error is PgUniqueViolationError {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';
}
