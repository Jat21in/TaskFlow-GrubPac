import { prisma } from '../config/prisma';
import { CrossTenantForbiddenError, NotFoundError } from '../utils/errors';
import { buildPaginationMetadata, getPagination, PaginationParams } from '../utils/pagination';
import { TaskStatus } from '@prisma/client';

export interface CreateProjectInput {
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
}

export class ProjectService {
  /**
   * Create a project strictly scoped to the authenticated tenant.
   */
  async createProject(orgId: string, userId: string, input: CreateProjectInput) {
    return prisma.project.create({
      data: {
        orgId,
        name: input.name,
        description: input.description,
        createdById: userId,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * List active projects for the tenant with pagination.
   */
  async listProjects(orgId: string, paginationParams: PaginationParams) {
    const { skip, take, page, limit } = getPagination(paginationParams);

    const where = {
      orgId,
      deletedAt: null,
    };

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              tasks: {
                where: { deletedAt: null },
              },
            },
          },
        },
      }),
    ]);

    return {
      projects,
      pagination: buildPaginationMetadata(total, page, limit),
    };
  }

  /**
   * Get project dashboard aggregating task status counts across the tenant's projects.
   */
  async getDashboard(orgId: string) {
    // Group active tasks in tenant by status
    const statusGroups = await prisma.task.groupBy({
      by: ['status'],
      where: {
        orgId,
        deletedAt: null,
        project: {
          deletedAt: null,
        },
      },
      _count: {
        id: true,
      },
    });

    const statusCounts: Record<TaskStatus, number> = {
      [TaskStatus.TODO]: 0,
      [TaskStatus.IN_PROGRESS]: 0,
      [TaskStatus.REVIEW]: 0,
      [TaskStatus.DONE]: 0,
    };

    let totalTasks = 0;
    statusGroups.forEach((group) => {
      statusCounts[group.status] = group._count.id;
      totalTasks += group._count.id;
    });

    const totalProjects = await prisma.project.count({
      where: {
        orgId,
        deletedAt: null,
      },
    });

    return {
      totalProjects,
      totalTasks,
      statusCounts,
    };
  }

  /**
   * Get a single project by ID with cross-tenant 403 protection.
   */
  async getProjectById(orgId: string, projectId: string) {
    const existing = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        tasks: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            tasks: { where: { deletedAt: null } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError(`Project with ID '${projectId}' not found`);
    }

    if (existing.orgId !== orgId) {
      throw new CrossTenantForbiddenError();
    }

    if (existing.deletedAt !== null) {
      throw new NotFoundError(`Project with ID '${projectId}' not found (deleted)`);
    }

    return existing;
  }

  /**
   * Update a project with tenant isolation check.
   */
  async updateProject(orgId: string, projectId: string, input: UpdateProjectInput) {
    await this.getProjectById(orgId, projectId);

    return prisma.project.update({
      where: { id: projectId },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && { description: input.description }),
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Soft delete a project (restricted to ORG_ADMIN).
   */
  async softDeleteProject(orgId: string, projectId: string) {
    await this.getProjectById(orgId, projectId);

    const now = new Date();

    // Soft delete the project and all its associated tasks
    await prisma.$transaction([
      prisma.project.update({
        where: { id: projectId },
        data: { deletedAt: now },
      }),
      prisma.task.updateMany({
        where: { projectId, deletedAt: null },
        data: { deletedAt: now },
      }),
    ]);

    return { message: `Project '${projectId}' and its tasks soft-deleted successfully` };
  }
}

export const projectService = new ProjectService();

