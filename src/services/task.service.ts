import { Prisma, TaskPriority, TaskStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BadRequestError, CrossTenantForbiddenError, NotFoundError } from '../utils/errors';
import { buildPaginationMetadata, getPagination, PaginationParams } from '../utils/pagination';

export interface CreateTaskInput {
  projectId: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | Date;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | Date | null;
  projectId?: string;
}

export interface TaskFilterParams extends PaginationParams {
  projectId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
}

export class TaskService {
  /**
   * Create a task scoped to tenant and project.
   */
  async createTask(orgId: string, userId: string, input: CreateTaskInput) {
    // Verify project belongs to tenant
    const project = await prisma.project.findUnique({
      where: { id: input.projectId },
    });

    if (!project) {
      throw new NotFoundError(`Project with ID '${input.projectId}' not found`);
    }

    if (project.orgId !== orgId) {
      throw new CrossTenantForbiddenError();
    }

    if (project.deletedAt !== null) {
      throw new BadRequestError('Cannot create a task in a deleted project');
    }

    const task = await prisma.task.create({
      data: {
        orgId,
        projectId: input.projectId,
        title: input.title,
        description: input.description,
        status: input.status || TaskStatus.TODO,
        priority: input.priority || TaskPriority.MEDIUM,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        createdById: userId,
      },
      include: {
        project: {
          select: { id: true, name: true },
        },
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return task;
  }

  /**
   * List tasks with multi-field filtering and pagination.
   */
  async listTasks(orgId: string, filters: TaskFilterParams) {
    const { skip, take, page, limit } = getPagination(filters);

    const where: Prisma.TaskWhereInput = {
      orgId,
      deletedAt: null,
      project: {
        deletedAt: null,
      },
    };

    if (filters.projectId) {
      where.projectId = filters.projectId;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.priority) {
      where.priority = filters.priority;
    }

    if (filters.assignee) {
      where.assignments = {
        some: {
          userId: filters.assignee,
        },
      };
    }

    if (filters.dueDateFrom || filters.dueDateTo) {
      where.dueDate = {};
      if (filters.dueDateFrom) {
        where.dueDate.gte = new Date(filters.dueDateFrom);
      }
      if (filters.dueDateTo) {
        where.dueDate.lte = new Date(filters.dueDateTo);
      }
    }

    const [total, tasks] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        skip,
        take,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        include: {
          project: {
            select: { id: true, name: true },
          },
          createdBy: {
            select: { id: true, name: true, email: true },
          },
          assignments: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          _count: {
            select: { comments: true },
          },
        },
      }),
    ]);

    return {
      tasks,
      pagination: buildPaginationMetadata(total, page, limit),
    };
  }

  /**
   * Full-Text Search on tasks matching title and description.
   */
  async searchTasks(orgId: string, searchQuery: string, paginationParams: PaginationParams) {
    const { skip, take, page, limit } = getPagination(paginationParams);

    if (!searchQuery || searchQuery.trim().length === 0) {
      return this.listTasks(orgId, paginationParams);
    }

    const cleanQuery = searchQuery.trim();

    try {
      // Execute PostgreSQL Full-Text Search using plainto_tsquery
      const tasks = await prisma.$queryRaw<any[]>`
        SELECT 
          t.id, t.org_id as "orgId", t.project_id as "projectId", t.title, t.description,
          t.status, t.priority, t.due_date as "dueDate", t.created_by_id as "createdById",
          t.created_at as "createdAt", t.updated_at as "updatedAt",
          p.name as "projectName",
          u.name as "createdByName", u.email as "createdByEmail"
        FROM tasks t
        JOIN projects p ON t.project_id = p.id
        JOIN users u ON t.created_by_id = u.id
        WHERE t.org_id = ${orgId}
          AND t.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND to_tsvector('english', coalesce(t.title, '') || ' ' || coalesce(t.description, '')) @@ plainto_tsquery('english', ${cleanQuery})
        ORDER BY ts_rank(to_tsvector('english', coalesce(t.title, '') || ' ' || coalesce(t.description, '')), plainto_tsquery('english', ${cleanQuery})) DESC
        OFFSET ${skip}
        LIMIT ${take};
      `;

      const totalResult = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*)::bigint as count
        FROM tasks t
        JOIN projects p ON t.project_id = p.id
        WHERE t.org_id = ${orgId}
          AND t.deleted_at IS NULL
          AND p.deleted_at IS NULL
          AND to_tsvector('english', coalesce(t.title, '') || ' ' || coalesce(t.description, '')) @@ plainto_tsquery('english', ${cleanQuery});
      `;

      const total = Number(totalResult[0]?.count || 0);

      return {
        tasks,
        pagination: buildPaginationMetadata(total, page, limit),
      };
    } catch {
      // Fallback to Prisma ILIKE search for non-Postgres test runners or unexpected errors
      const where: Prisma.TaskWhereInput = {
        orgId,
        deletedAt: null,
        project: { deletedAt: null },
        OR: [
          { title: { contains: cleanQuery, mode: 'insensitive' } },
          { description: { contains: cleanQuery, mode: 'insensitive' } },
        ],
      };

      const [total, tasks] = await Promise.all([
        prisma.task.count({ where }),
        prisma.task.findMany({
          where,
          skip,
          take,
          include: {
            project: { select: { id: true, name: true } },
            createdBy: { select: { id: true, name: true, email: true } },
          },
        }),
      ]);

      return {
        tasks,
        pagination: buildPaginationMetadata(total, page, limit),
      };
    }
  }

  /**
   * Get single task with assignments and comments.
   */
  async getTaskById(orgId: string, taskId: string) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        project: { select: { id: true, name: true, deletedAt: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        assignments: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            assignedBy: { select: { id: true, name: true, email: true } },
          },
        },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    if (!task) {
      throw new NotFoundError(`Task with ID '${taskId}' not found`);
    }

    if (task.orgId !== orgId) {
      throw new CrossTenantForbiddenError();
    }

    if (task.deletedAt !== null) {
      throw new NotFoundError(`Task with ID '${taskId}' not found (deleted)`);
    }

    return task;
  }

  /**
   * Update task details.
   */
  async updateTask(orgId: string, taskId: string, input: UpdateTaskInput) {
    await this.getTaskById(orgId, taskId);

    if (input.projectId) {
      const targetProject = await prisma.project.findUnique({
        where: { id: input.projectId },
      });
      if (!targetProject) {
        throw new NotFoundError(`Project with ID '${input.projectId}' not found`);
      }
      if (targetProject.orgId !== orgId) {
        throw new CrossTenantForbiddenError();
      }
    }

    return prisma.task.update({
      where: { id: taskId },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.status !== undefined && { status: input.status }),
        ...(input.priority !== undefined && { priority: input.priority }),
        ...(input.dueDate !== undefined && {
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
        }),
        ...(input.projectId !== undefined && { projectId: input.projectId }),
      },
      include: {
        project: { select: { id: true, name: true } },
        assignments: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });
  }

  /**
   * Soft delete task.
   */
  async softDeleteTask(orgId: string, taskId: string) {
    await this.getTaskById(orgId, taskId);

    await prisma.task.update({
      where: { id: taskId },
      data: { deletedAt: new Date() },
    });

    return { message: `Task '${taskId}' soft-deleted successfully` };
  }

  /**
   * Assign a user to a task.
   */
  async assignUser(orgId: string, taskId: string, assignedById: string, targetUserId: string) {
    const task = await this.getTaskById(orgId, taskId);

    // Verify target user is a member of this tenant
    const membership = await prisma.orgMember.findUnique({
      where: {
        orgId_userId: {
          orgId,
          userId: targetUserId,
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    if (!membership) {
      throw new BadRequestError(`User '${targetUserId}' is not a member of this organization`);
    }

    // Check if already assigned
    const existingAssignment = await prisma.taskAssignment.findUnique({
      where: {
        taskId_userId: {
          taskId,
          userId: targetUserId,
        },
      },
    });

    if (existingAssignment) {
      return {
        assignment: existingAssignment,
        task,
        targetUser: membership.user,
        alreadyAssigned: true,
      };
    }

    const assignment = await prisma.taskAssignment.create({
      data: {
        taskId,
        userId: targetUserId,
        assignedById,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return {
      assignment,
      task,
      targetUser: membership.user,
      alreadyAssigned: false,
    };
  }

  /**
   * Unassign user from task.
   */
  async unassignUser(orgId: string, taskId: string, targetUserId: string) {
    await this.getTaskById(orgId, taskId);

    const existing = await prisma.taskAssignment.findUnique({
      where: {
        taskId_userId: {
          taskId,
          userId: targetUserId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundError(`User '${targetUserId}' is not assigned to task '${taskId}'`);
    }

    await prisma.taskAssignment.delete({
      where: {
        taskId_userId: {
          taskId,
          userId: targetUserId,
        },
      },
    });

    return { message: `User '${targetUserId}' unassigned from task '${taskId}' successfully` };
  }

  /**
   * Bulk update status for multiple tasks.
   */
  async bulkUpdateStatus(orgId: string, taskIds: string[], status: TaskStatus) {
    if (!taskIds || taskIds.length === 0) {
      throw new BadRequestError('taskIds array cannot be empty');
    }

    // Check all tasks exist and belong to this organization
    const existingTasks = await prisma.task.findMany({
      where: {
        id: { in: taskIds },
      },
      select: {
        id: true,
        orgId: true,
        deletedAt: true,
      },
    });

    // Check for cross-tenant access attempts
    const foreignTask = existingTasks.find((t) => t.orgId !== orgId);
    if (foreignTask) {
      throw new CrossTenantForbiddenError();
    }

    if (existingTasks.length !== taskIds.length) {
      throw new NotFoundError('One or more task IDs do not exist');
    }

    const result = await prisma.task.updateMany({
      where: {
        id: { in: taskIds },
        orgId,
        deletedAt: null,
      },
      data: {
        status,
      },
    });

    return {
      updatedCount: result.count,
      status,
    };
  }

  /**
   * Add a comment to a task.
   */
  async addComment(orgId: string, taskId: string, userId: string, content: string) {
    await this.getTaskById(orgId, taskId);

    return prisma.comment.create({
      data: {
        taskId,
        userId,
        content,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
  }

  /**
   * List comments on a task.
   */
  async listComments(orgId: string, taskId: string, paginationParams: PaginationParams) {
    await this.getTaskById(orgId, taskId);
    const { skip, take, page, limit } = getPagination(paginationParams);

    const where = { taskId };

    const [total, comments] = await Promise.all([
      prisma.comment.count({ where }),
      prisma.comment.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'asc' },
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    return {
      comments,
      pagination: buildPaginationMetadata(total, page, limit),
    };
  }
}

export const taskService = new TaskService();

