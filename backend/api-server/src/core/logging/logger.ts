import pino from 'pino';
import { env, isProduction } from '../../config/environment.config';

const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'password',
  'passwordHash',
  'password_hash',
  'token',
  'accessToken',
  'refreshToken',
  '*.password',
  '*.passwordHash',
];

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
  transport: isProduction
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
      },
});
