import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { backendRoot, env } from './config/env.js';
import { clientIp } from './middleware/client-ip.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { createLimiters } from './middleware/rate-limit.js';
import { createRoutes } from './routes/index.js';

export function createApp({ limits: overrides, trustProxy = env.TRUST_PROXY, clientIpHeader = env.CLIENT_IP_HEADER } = {}) {
  const app = express();
  const limits = createLimiters(overrides);
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  if (clientIpHeader) app.use(clientIp(clientIpHeader));

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], fontSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"],
          formAction: ["'self'"], frameAncestors: ["'none'"],
          ...(env.COOKIE_SECURE && { upgradeInsecureRequests: [] }),
        },
      },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: env.COOKIE_SECURE,
    }),
  );

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', limits.general, cookieParser(), csrfProtection, express.json({ limit: '10kb' }), createRoutes(limits));
  app.use('/api', notFound);

  // After "npm run build" the API also serves the website, under the same security headers.
  const site = path.resolve(backendRoot, '../frontend/dist');
  if (fs.existsSync(path.join(site, 'index.html'))) {
    app.use(express.static(site));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(site, 'index.html')));
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
