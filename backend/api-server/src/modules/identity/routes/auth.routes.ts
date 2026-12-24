import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { securityConfig } from '../../../config/security.config';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody, validateQuery } from '../../../core/validators/validate-request';
import * as authController from '../controllers/auth.controller';
import { changePasswordSchema, loginSchema, registerSchema, usernameAvailabilityQuerySchema } from '../validators/auth.validators';

const router = Router();

const loginRateLimiter = rateLimit({
  windowMs: securityConfig.loginRateLimit.windowMs,
  limit: securityConfig.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.', errors: [] },
});

const registerRateLimiter = rateLimit({
  windowMs: securityConfig.registerRateLimit.windowMs,
  limit: securityConfig.registerRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many registration attempts. Please try again later.', errors: [] },
});

const usernameCheckRateLimiter = rateLimit({
  windowMs: securityConfig.usernameCheckRateLimit.windowMs,
  limit: securityConfig.usernameCheckRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many username checks. Please slow down.', errors: [] },
});

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Authentication]
 *     summary: Create a new user account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, fullName, email, mobileNumber, password, confirmPassword]
 *             properties:
 *               username:
 *                 type: string
 *               fullName:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               mobileNumber:
 *                 type: string
 *               password:
 *                 type: string
 *                 format: password
 *               confirmPassword:
 *                 type: string
 *                 format: password
 *     responses:
 *       201:
 *         description: Account created successfully
 *       409:
 *         description: Username, email or mobile number already in use
 *       422:
 *         description: Request validation failed
 *       429:
 *         description: Too many registration attempts
 */
router.post('/register', registerRateLimiter, validateBody(registerSchema), authController.register);

/**
 * @openapi
 * /auth/username-availability:
 *   get:
 *     tags: [Authentication]
 *     summary: Check whether a username is already taken
 *     description: Read-only check used by the registration form to give live feedback as the user types. Not authoritative - registration still independently rejects a duplicate username.
 *     parameters:
 *       - in: query
 *         name: username
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Availability result
 *       422:
 *         description: Request validation failed
 *       429:
 *         description: Too many checks
 */
router.get(
  '/username-availability',
  usernameCheckRateLimiter,
  validateQuery(usernameAvailabilityQuerySchema),
  authController.checkUsernameAvailability,
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: Authenticate a user and start a server-side session
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 format: password
 *               rememberMe:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Login successful, session cookie is set
 *       401:
 *         description: Invalid credentials, inactive account or locked account
 *       422:
 *         description: Request validation failed
 *       429:
 *         description: Too many login attempts
 */
router.post('/login', loginRateLimiter, validateBody(loginSchema), authController.login);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     tags: [Authentication]
 *     summary: End the current session
 *     responses:
 *       200:
 *         description: Logout successful
 *       401:
 *         description: No active session
 *     security:
 *       - cookieAuth: []
 */
router.post('/logout', requireSession, authController.logout);

/**
 * @openapi
 * /auth/session:
 *   get:
 *     tags: [Authentication]
 *     summary: Return the currently authenticated user, if any
 *     responses:
 *       200:
 *         description: Session is active
 *       401:
 *         description: No active session
 *     security:
 *       - cookieAuth: []
 */
router.get('/session', requireSession, authController.getSession);

/**
 * @openapi
 * /auth/change-password:
 *   post:
 *     tags: [Authentication]
 *     summary: Change the current user's password
 *     description: Requires the current password, same as any password change - clears must-change-password if it was set (e.g. after an admin-assigned temporary password).
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Password changed successfully
 *       401:
 *         description: No active session
 *       422:
 *         description: Request validation failed, or the current password is incorrect
 */
router.post('/change-password', requireSession, validateBody(changePasswordSchema), authController.changePassword);

export default router;
