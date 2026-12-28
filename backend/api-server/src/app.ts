import connectPgSimple from 'connect-pg-simple';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env, isProduction } from './config/environment.config';
import { securityConfig } from './config/security.config';
import './core/authentication/session.types';
import { checkDatabaseHealth, pool } from './core/database/pool/pool';
import { errorHandler } from './core/middleware/error-handler';
import { notFoundHandler } from './core/middleware/not-found';
import { requestContext } from './core/middleware/request-context';
import { logger } from './core/logging/logger';
import { sendSuccess } from './core/utilities/api-response';
import accountingRoutes from './modules/accounting/routes/accounting.routes';
import branchRoutes from './modules/branch/routes/branch.routes';
import customerRoutes from './modules/customer/routes/customer.routes';
import discountRoutes from './modules/discount/routes/discount.routes';
import employeeManagementRoutes from './modules/employee-management/routes/employee.routes';
import firstWeighmentRoutes from './modules/first-weighment/routes/first-weighment.routes';
import gateEntryRoutes from './modules/gate-entry/routes/gate-entry.routes';
import generalSettingsRoutes from './modules/general-settings/routes/general-settings.routes';
import grnRoutes from './modules/grn/routes/grn.routes';
import authRoutes from './modules/identity/routes/auth.routes';
import itemRoutes from './modules/item/routes/item.routes';
import organizationRoutes from './modules/organization/routes/organization.routes';
import platformRoutes from './modules/platform/routes/platform.routes';
import purchaseConfigRoutes from './modules/purchase-config/routes/purchase-config.routes';
import purchaseInvoiceRoutes from './modules/purchase-invoice/routes/purchase-invoice.routes';
import refNumberSettingRoutes from './modules/ref-number-setting/routes/ref-number-setting.routes';
import roleManagementRoutes from './modules/role-management/routes/role.routes';
import secondWeighmentRoutes from './modules/second-weighment/routes/second-weighment.routes';
import storageLocationRoutes from './modules/storage-location/routes/storage-location.routes';
import supplierRoutes from './modules/supplier/routes/supplier.routes';
import supplierPpConfigRoutes from './modules/supplier-pp-config/routes/supplier-pp-config.routes';
import transportCompanyRoutes from './modules/transport-company/routes/transport-company.routes';
import userManagementRoutes from './modules/user-management/routes/user-management.routes';
import vehicleRoutes from './modules/vehicle/routes/vehicle.routes';
import warehouseRoutes from './modules/warehouse/routes/warehouse.routes';
import { openApiSpec } from './documentation/swagger';

const PgSessionStore = connectPgSimple(session);

export function createApp(): Express {
  const app = express();

  // Behind the TLS-terminating proxy in front of this process, the connection to this process is
  // plain HTTP - without this, Express never sees req.secure as true, so express-session silently
  // drops the Secure, SameSite=None session cookie set in security.config.ts.
  if (isProduction) {
    app.set('trust proxy', 1);

    // API Gateway's HTTP proxy integration reports the originating protocol via the RFC 7239
    // `Forwarded` header (e.g. `proto=https`), not the de-facto `X-Forwarded-Proto` header that
    // Express's trust proxy setting actually reads - translate it so req.secure resolves correctly.
    app.use((req, _res, next) => {
      const forwarded = req.headers.forwarded;
      if (!req.headers['x-forwarded-proto'] && typeof forwarded === 'string') {
        const match = /proto=([^;]+)/i.exec(forwarded);
        if (match) {
          req.headers['x-forwarded-proto'] = match[1].trim();
        }
      }
      next();
    });
  }

  app.disable('x-powered-by');
  // Every response here is cookie-session-scoped tenant/user data - ETag/Last-Modified validators
  // and any Cache-Control other than no-store let a shared browser HTTP cache (keyed only by URL,
  // never by cookie) replay one signed-in user's response to the next user who signs in on the
  // same browser profile without a hard reload, which is a cross-tenant data leak.
  app.set('etag', false);
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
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
  app.use('/api/v1/platform', platformRoutes);
  app.use('/api/v1/organizations', organizationRoutes);
  app.use('/api/v1/branches', branchRoutes);
  app.use('/api/v1/warehouses', warehouseRoutes);
  app.use('/api/v1/storage-locations', storageLocationRoutes);
  app.use('/api/v1/suppliers', supplierRoutes);
  app.use('/api/v1/customers', customerRoutes);
  app.use('/api/v1/items', itemRoutes);
  app.use('/api/v1/discounts', discountRoutes);
  app.use('/api/v1/transport-companies', transportCompanyRoutes);
  app.use('/api/v1/vehicles', vehicleRoutes);
  app.use('/api/v1/roles', roleManagementRoutes);
  app.use('/api/v1/employees', employeeManagementRoutes);
  app.use('/api/v1/users', userManagementRoutes);
  app.use('/api/v1/general-settings', generalSettingsRoutes);
  app.use('/api/v1/ref-number-settings', refNumberSettingRoutes);
  app.use('/api/v1/gate-entries', gateEntryRoutes);
  app.use('/api/v1/first-weighments', firstWeighmentRoutes);
  app.use('/api/v1/second-weighments', secondWeighmentRoutes);
  app.use('/api/v1/grns', grnRoutes);
  app.use('/api/v1/supplier-pp-configs', supplierPpConfigRoutes);
  app.use('/api/v1/purchase-config', purchaseConfigRoutes);
  app.use('/api/v1/purchase-invoices', purchaseInvoiceRoutes);
  app.use('/api/v1/chart-of-accounts', accountingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
