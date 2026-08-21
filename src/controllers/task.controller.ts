import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { TaskPriority, TaskStatus } from '@prisma/client';
import { taskService } from '../services/task.service';
import { emailQueueService } from '../queues/email.queue';
import { sendSuccess } from '../utils/response';

export const createTaskSchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
  title: z.string().min(1, 'Title is required').max(200, 'Title too long'),
  description: z.string().max(5000).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  dueDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
});

export const updateTaskSchema = z.object({
  projectId: z.string().min(1).optional(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  dueDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).nullable().optional(),
});

export const taskFilterSchema = z.object({
  projectId: z.string().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  assignee: z.string().optional(),
  dueDateFrom: z.string().optional(),
  dueDateTo: z.string().optional(),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(100).optional(),
});

export const taskSearchSchema = z.object({
  q: z.string().min(1, 'Search query is required'),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(100).optional(),
});

export const assignTaskSchema = z.object({
  userId: z.string().min(1, 'User ID to assign is required'),
});

export const bulkUpdateTaskSchema = z.object({
  taskIds: z.array(z.string().min(1)).min(1, 'At least one task ID is required'),
  status: z.nativeEnum(TaskStatus),
});

export const createCommentSchema = z.object({
  content: z.string().min(1, 'Comment content cannot be empty').max(2000),
});

export const taskIdParamSchema = z.object({
  id: z.string().min(1, 'Task ID is required'),
});

export class TaskController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const task = await taskService.createTask(user.orgId, user.userId, req.body);
      return sendSuccess(res, task, 201, 'Task created successfully');
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const result = await taskService.listTasks(user.orgId, req.query as any);
      return sendSuccess(res, result.tasks, 200, undefined, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async search(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const { q, page, limit } = req.query as any;
      const result = await taskService.searchTasks(user.orgId, q, { page, limit });
      return sendSuccess(res, result.tasks, 200, undefined, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async getOne(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const task = await taskService.getTaskById(user.orgId, req.params.id);
      return sendSuccess(res, task, 200);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const task = await taskService.updateTask(user.orgId, req.params.id, req.body);
      return sendSuccess(res, task, 200, 'Task updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const result = await taskService.softDeleteTask(user.orgId, req.params.id);
      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }

  async assign(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const { userId: targetUserId } = req.body;
      const result = await taskService.assignUser(user.orgId, req.params.id, user.userId, targetUserId);

      // Persistence is complete. Enqueue email notification job with deduplication
      let jobResult: { jobId?: string; deduped: boolean } = { deduped: false };
      if (!result.alreadyAssigned) {
        jobResult = await emailQueueService.enqueueAssignmentEmail({
          taskId: result.task.id,
          taskTitle: result.task.title,
          assigneeId: result.targetUser.id,
          assigneeName: result.targetUser.name,
          assigneeEmail: result.targetUser.email,
          assignedById: user.userId,
          projectName: result.task.project?.name || 'TaskFlow Project',
          dueDate: result.task.dueDate ? result.task.dueDate.toISOString() : null,
          orgId: user.orgId,
        });
      }

      return sendSuccess(
        res,
        {
          assignment: result.assignment,
          jobId: jobResult.jobId || null,
          deduped: jobResult.deduped,
        },
        200,
        'User assigned to task successfully'
      );
    } catch (error) {
      next(error);
    }
  }

  async unassign(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const { userId: targetUserId } = req.body;
      const result = await taskService.unassignUser(user.orgId, req.params.id, targetUserId);
      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }

  async bulkUpdate(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const { taskIds, status } = req.body;
      const result = await taskService.bulkUpdateStatus(user.orgId, taskIds, status);
      return sendSuccess(res, result, 200, 'Tasks updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async addComment(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const comment = await taskService.addComment(user.orgId, req.params.id, user.userId, req.body.content);
      return sendSuccess(res, comment, 201, 'Comment added successfully');
    } catch (error) {
      next(error);
    }
  }

  async listComments(req: Request, res: Response, next: NextFunction) {
    try {
      const user = req.user!;
      const result = await taskService.listComments(user.orgId, req.params.id, req.query as any);
      return sendSuccess(res, result.comments, 200, undefined, result.pagination);
    } catch (error) {
      next(error);
    }
  }
}

export const taskController = new TaskController();
