import swaggerJsdoc from 'swagger-jsdoc';
import { env } from '../config/environment.config';
import { securityConfig } from '../config/security.config';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'ERP Platform API',
      version: '0.1.0',
      description: 'Generic multi-tenant, multi-industry ERP platform backend API.',
    },
    servers: [{ url: `/api/v1`, description: 'API v1' }],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: securityConfig.session.cookieName,
        },
      },
      schemas: {
        SuccessResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object' },
            meta: { type: 'object', nullable: true },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  },
  apis: [
    env.NODE_ENV === 'production'
      ? `${__dirname}/../modules/**/routes/*.js`
      : `${__dirname}/../modules/**/routes/*.ts`,
  ],
};

export const openApiSpec = swaggerJsdoc(options);
