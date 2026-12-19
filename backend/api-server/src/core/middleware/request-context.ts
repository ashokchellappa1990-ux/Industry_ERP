import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const correlationId = (req.get('x-correlation-id') || randomUUID()).slice(0, 100);
  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  next();
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}
