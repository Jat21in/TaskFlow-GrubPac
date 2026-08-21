import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  createProjectSchema,
  projectController,
  projectIdParamSchema,
  projectPaginationSchema,
  updateProjectSchema,
} from '../controllers/project.controller';
import { authenticateJWT } from '../middleware/auth.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { validateRequest } from '../middleware/validate.middleware';

const router = Router();

// Protect all project routes with JWT Authentication
router.use(authenticateJWT);

router.post(
  '/',
  validateRequest({ body: createProjectSchema }),
  projectController.create
);

router.get(
  '/',
  validateRequest({ query: projectPaginationSchema }),
  projectController.list
);

router.get(
  '/dashboard',
  projectController.dashboard
);

router.get(
  '/:id',
  validateRequest({ params: projectIdParamSchema }),
  projectController.getOne
);

router.put(
  '/:id',
  validateRequest({ params: projectIdParamSchema, body: updateProjectSchema }),
  projectController.update
);

// Admin-only soft delete
router.delete(
  '/:id',
  requireRole([Role.ORG_ADMIN]),
  validateRequest({ params: projectIdParamSchema }),
  projectController.delete
);

export default router;

