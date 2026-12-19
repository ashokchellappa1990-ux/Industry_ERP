import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../exceptions/app-error';

export function requireSession(req: Request, _res: Response, next: NextFunction): void {
  if (!req.session.userId) {
    next(new UnauthorizedError('Authentication is required'));
    return;
  }

  next();
}
