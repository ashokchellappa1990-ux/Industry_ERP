import type { NextFunction, Request, Response } from 'express';
import { isProduction } from '../../config/environment.config';
import { AppError } from '../exceptions/app-error';
import { logger } from '../logging/logger';
import { sendError } from '../utilities/api-response';

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error({ err: error, correlationId: req.correlationId }, error.message);
    } else {
      logger.warn({ correlationId: req.correlationId, statusCode: error.statusCode }, error.message);
    }

    sendError(res, error.statusCode, error.message, error.errors);
    return;
  }

  logger.error({ err: error, correlationId: req.correlationId }, 'Unhandled error');

  sendError(
    res,
    500,
    isProduction ? 'An unexpected error occurred' : (error as Error)?.message || 'An unexpected error occurred',
  );
}
