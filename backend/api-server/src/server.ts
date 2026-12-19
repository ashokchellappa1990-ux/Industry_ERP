import { createApp } from './app';
import { env } from './config/environment.config';
import { closePool } from './core/database/pool/pool';
import { logger } from './core/logging/logger';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`ERP Platform API listening on port ${env.PORT} (${env.NODE_ENV})`);
  if (env.NODE_ENV !== 'production') {
    logger.info(`Swagger UI available at http://localhost:${env.PORT}/api-docs`);
  }
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down gracefully`);

  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, 'Error while closing HTTP server');
    }

    await closePool();
    process.exit(error ? 1 : 0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (error) => {
  logger.error({ err: error }, 'Uncaught exception');
  process.exit(1);
});
