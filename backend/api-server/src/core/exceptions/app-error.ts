export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors?: FieldError[];
  public readonly isOperational = true;

  constructor(message: string, statusCode: number, errors?: FieldError[]) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(errors: FieldError[], message = 'Invalid request') {
    super(message, 422, errors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required') {
    super(message, 401);
  }
}

export class InvalidCredentialsError extends AppError {
  constructor(message = 'Invalid email or password') {
    super(message, 401);
  }
}

export class AccountLockedError extends AppError {
  constructor(message = 'Account is temporarily locked due to repeated failed login attempts') {
    super(message, 401);
  }
}

export class AccountInactiveError extends AppError {
  constructor(message = 'Account is inactive') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists', errors?: FieldError[]) {
    super(message, 409, errors);
  }
}
