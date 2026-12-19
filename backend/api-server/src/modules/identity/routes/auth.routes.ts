import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { securityConfig } from '../../../config/security.config';
import { requireSession } from '../../../core/middleware/require-session';
import { validateBody } from '../../../core/validators/validate-request';
import * as authController from '../controllers/auth.controller';
import { loginSchema } from '../validators/auth.validators';

const router = Router();

const loginRateLimiter = rateLimit({
  windowMs: securityConfig.loginRateLimit.windowMs,
  limit: securityConfig.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.', errors: [] },
});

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

export default router;
