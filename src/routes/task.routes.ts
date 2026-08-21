import { Router } from 'express';
import {
  assignTaskSchema,
  bulkUpdateTaskSchema,
  createCommentSchema,
  createTaskSchema,
  taskController,
  taskFilterSchema,
  taskIdParamSchema,
  taskSearchSchema,
  updateTaskSchema,
} from '../controllers/task.controller';
import { authenticateJWT } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';

const router = Router();

// Protect all task routes with JWT Authentication
router.use(authenticateJWT);

router.post(
  '/',
  validateRequest({ body: createTaskSchema }),
  taskController.create
);

router.get(
  '/',
  validateRequest({ query: taskFilterSchema }),
  taskController.list
);

router.get(
  '/search',
  validateRequest({ query: taskSearchSchema }),
  taskController.search
);

router.post(
  '/bulk/update',
  validateRequest({ body: bulkUpdateTaskSchema }),
  taskController.bulkUpdate
);

router.get(
  '/:id',
  validateRequest({ params: taskIdParamSchema }),
  taskController.getOne
);

router.put(
  '/:id',
  validateRequest({ params: taskIdParamSchema, body: updateTaskSchema }),
  taskController.update
);

router.delete(
  '/:id',
  validateRequest({ params: taskIdParamSchema }),
  taskController.delete
);

router.post(
  '/:id/assign',
  validateRequest({ params: taskIdParamSchema, body: assignTaskSchema }),
  taskController.assign
);

router.post(
  '/:id/unassign',
  validateRequest({ params: taskIdParamSchema, body: assignTaskSchema }),
  taskController.unassign
);

router.post(
  '/:id/comments',
  validateRequest({ params: taskIdParamSchema, body: createCommentSchema }),
  taskController.addComment
);

router.get(
  '/:id/comments',
  validateRequest({ params: taskIdParamSchema }),
  taskController.listComments
);

export default router;

