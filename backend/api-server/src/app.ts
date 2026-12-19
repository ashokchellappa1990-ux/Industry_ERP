import connectPgSimple from 'connect-pg-simple';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/environment.config';
import { securityConfig } from './config/security.config';
import './core/authentication/session.types';
import { checkDatabaseHealth, pool } from './core/database/pool/pool';
import { errorHandler } from './core/middleware/error-handler';
import { notFoundHandler } from './core/middleware/not-found';
import { requestContext } from './core/middleware/request-context';
import { logger } from './core/logging/logger';
import { sendSuccess } from './core/utilities/api-response';
import authRoutes from './modules/identity/routes/auth.routes';
import { openApiSpec } from './documentation/swagger';

const PgSessionStore = connectPgSimple(session);

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors(securityConfig.cors));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser(securityConfig.cookieSecret));
  app.use(requestContext);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.correlationId ?? '',
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );

  app.use(
    session({
      store: new PgSessionStore({ pool, tableName: 'sessions', createTableIfMissing: false }),
      name: securityConfig.session.cookieName,
      secret: securityConfig.session.secret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: securityConfig.session.cookie,
    }),
  );

  app.get('/health', async (_req, res) => {
    const databaseHealthy = await checkDatabaseHealth();
    sendSuccess(res, { database: databaseHealthy ? 'up' : 'down' }, 'Health check');
  });

  if (env.NODE_ENV !== 'production') {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  app.use('/api/v1/auth', authRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
