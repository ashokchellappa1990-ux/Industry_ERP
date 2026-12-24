import type { Request, Response } from 'express';
import { securityConfig } from '../../../config/security.config';
import { UnauthorizedError } from '../../../core/exceptions/app-error';
import { sendSuccess } from '../../../core/utilities/api-response';
import { asyncHandler } from '../../../core/utilities/async-handler';
import { authService, registrationService } from '../identity.container';
import type { ChangePasswordRequestBody, LoginRequestBody, RegisterRequestBody, UsernameAvailabilityQuery } from '../validators/auth.validators';

function requestContext(req: Request) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as RegisterRequestBody;

  const user = await registrationService.register(
    {
      username: body.username,
      email: body.email,
      mobileNumber: body.mobileNumber,
      fullName: body.fullName,
      password: body.password,
    },
    requestContext(req),
  );

  sendSuccess(res, { user }, 'Account created successfully', 201);
});

export const checkUsernameAvailability = asyncHandler(async (req: Request, res: Response) => {
  const { username } = req.query as unknown as UsernameAvailabilityQuery;

  const available = await registrationService.checkUsernameAvailability(username);

  sendSuccess(res, { username, available }, available ? 'Username is available' : 'Username is already taken');
});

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

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.session.userId as string;
  const body = req.body as ChangePasswordRequestBody;

  await authService.changePassword(userId, body.currentPassword, body.newPassword);

  sendSuccess(res, null, 'Password changed successfully');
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
