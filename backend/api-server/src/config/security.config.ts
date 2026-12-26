import { env, isProduction } from './environment.config';

export const securityConfig = {
  session: {
    secret: env.SESSION_SECRET,
    cookieName: env.SESSION_COOKIE_NAME,
    maxAgeMs: env.SESSION_MAX_AGE_MS,
    cookie: {
      httpOnly: true,
      secure: isProduction,
      // The deployed frontend (Amplify) and backend (App Runner) sit on two different sites, not
      // just different ports like local dev - a cross-site fetch only carries the session cookie
      // if it's SameSite=None, which browsers in turn require to be paired with Secure.
      sameSite: isProduction ? ('none' as const) : ('lax' as const),
      maxAge: env.SESSION_MAX_AGE_MS,
    },
  },
  cookieSecret: env.COOKIE_SECRET,
  cors: {
    origin: env.FRONTEND_URL,
    credentials: true,
  },
  loginRateLimit: {
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    max: env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
  },
  registerRateLimit: {
    windowMs: env.REGISTER_RATE_LIMIT_WINDOW_MS,
    max: env.REGISTER_RATE_LIMIT_MAX_ATTEMPTS,
  },
  usernameCheckRateLimit: {
    windowMs: env.USERNAME_CHECK_RATE_LIMIT_WINDOW_MS,
    max: env.USERNAME_CHECK_RATE_LIMIT_MAX_ATTEMPTS,
  },
  accountLockout: {
    threshold: env.ACCOUNT_LOCKOUT_THRESHOLD,
    durationMs: env.ACCOUNT_LOCKOUT_DURATION_MS,
  },
  argon2: {
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  },
} as const;
