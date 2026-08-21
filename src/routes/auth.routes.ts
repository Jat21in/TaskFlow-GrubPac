import { Router } from 'express';
import {
  authController,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from '../controllers/auth.controller';
import { validateRequest } from '../middleware/validate.middleware';
import { authRateLimiter } from '../middleware/rateLimiter.middleware';
import { authenticateJWT } from '../middleware/auth.middleware';

const router = Router();

// Apply auth rate limiter (10 requests/minute/IP) to all authentication endpoints
router.use(authRateLimiter);

router.post(
  '/register',
  validateRequest({ body: registerSchema }),
  authController.register
);

router.post(
  '/login',
  validateRequest({ body: loginSchema }),
  authController.login
);

router.post(
  '/refresh',
  validateRequest({ body: refreshSchema }),
  authController.refresh
);

router.post(
  '/logout',
  validateRequest({ body: logoutSchema }),
  authController.logout
);

router.post(
  '/logout-all',
  authenticateJWT,
  authController.logoutAll
);

export default router;

