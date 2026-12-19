import type { Request, Response } from 'express';
import { sendError } from '../utilities/api-response';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, `No route matches ${req.method} ${req.originalUrl}`);
}
