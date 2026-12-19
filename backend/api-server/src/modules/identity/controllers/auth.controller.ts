import type { Request, Response } from 'express';
import { securityConfig } from '../../../config/security.config';
import { UnauthorizedError } from '../../../core/exceptions/app-error';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { authService } from '../identity.container';
import type { LoginRequestBody } from '../validators/auth.validators';

function requestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as LoginRequestBody;

  const user = await authService.login(
    { email: body.email, password: body.password, rememberMe: body.rememberMe },
    requestContext(req),
  );

  req.session.userId = user.id;

  sendSuccess(res, { user }, 'Login successful');
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId ?? null;
  const context = requestContext(req);

  await new Promise<void>((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });

  res.clearCookie(securityConfig.session.cookieName);

  if (userId) {
    await authService.recordLogout(userId, context);
  }

  sendSuccess(res, null, 'Logged out successfully');
});

export const getSession = asyncHandler(async (req: Request, res: Response) => {
  if (!req.session.userId) {
    throw new UnauthorizedError('No active session');
  }

  const user = await authService.getSessionUser(req.session.userId);

  if (!user) {
    throw new UnauthorizedError('No active session');
  }

  sendSuccess(res, { user }, 'Session is active');
});
