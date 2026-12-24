import type { Response } from 'express';
import type { FieldError } from '../exceptions/app-error';

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Operation completed successfully',
  statusCode = 200,
  meta: Record<string, unknown> | null = null,
): void {
  res.status(statusCode).json({
    success: true,
    message,
    data,
    meta,
  });
}

export function sendError(res: Response, statusCode: number, message: string, errors?: FieldError[]): void {
  res.status(statusCode).json({
    success: false,
    message,
    errors: errors ?? [],
  });
}
