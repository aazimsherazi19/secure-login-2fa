import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import * as twoFactor from '../controllers/two-factor.controller.js';
import * as user from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { issueCsrfToken } from '../middleware/csrf.js';
import { validate } from '../middleware/validate.js';
import * as schema from '../validators/schemas.js';

export function createRoutes(limits) {
  const router = Router();
  router.get('/health', (_req, res) => res.json({ status: 'ok' }));

  // Public
  router.get('/auth/csrf', issueCsrfToken);
  router.post('/auth/register', limits.register, validate(schema.registerSchema), auth.register);
  router.post('/auth/login', limits.login, validate(schema.loginSchema), auth.login);
  router.get('/auth/2fa/challenge', auth.challenge);
  router.post('/auth/2fa/verify', limits.verify, validate(schema.verifySchema), auth.verify);
  router.post('/auth/logout', auth.logout);
  router.post('/auth/forgot-password', limits.reset, validate(schema.forgotSchema), auth.forgotPassword);
  router.post('/auth/reset-password', limits.reset, validate(schema.resetSchema), auth.resetPassword);

  // Everything below needs a complete session
  router.use(requireAuth);
  router.get('/auth/me', auth.me);
  router.get('/user/dashboard', user.dashboard);
  router.get('/user/login-history', validate(schema.historyQuerySchema, 'query'), user.history);
  router.patch('/user/profile', validate(schema.profileSchema), user.profile);
  router.post('/user/password', limits.sensitive, validate(schema.changePasswordSchema), user.password);
  router.post('/2fa/setup', limits.sensitive, validate(schema.passwordOnlySchema), twoFactor.setup);
  router.post('/2fa/enable', limits.sensitive, validate(schema.enableSchema), twoFactor.enable);
  router.post('/2fa/disable', limits.sensitive, validate(schema.disableSchema), twoFactor.disable);
  router.post('/2fa/backup-codes', limits.sensitive, validate(schema.regenerateSchema), twoFactor.regenerate);
  return router;
}
