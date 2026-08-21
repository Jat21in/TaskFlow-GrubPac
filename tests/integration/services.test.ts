import { authService } from '../../src/services/auth.service';
import { projectService } from '../../src/services/project.service';
import { taskService } from '../../src/services/task.service';
import { emailQueueService } from '../../src/queues/email.queue';
import { prisma } from '../../src/config/prisma';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  TooManyRequestsError,
  CrossTenantForbiddenError,
} from '../../src/utils/errors';
import { Role, TaskPriority, TaskStatus } from '@prisma/client';
import {
  mockAdminUserA,
  mockMemberUserA,
  mockProjectA,
  mockProjectB,
  mockTaskA,
  mockTenantA,
} from '../fixtures/testData';
import { hashPassword } from '../../src/utils/password';
import { hashToken } from '../../src/utils/tokens';

// Mock Redis & BullMQ
jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    status: 'ready',
    on: jest.fn(),
    set: jest.fn().mockResolvedValue('OK'),
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
    quit: jest.fn().mockResolvedValue('OK'),
  }));
});

jest.mock('bullmq', () => {
  return {
    Queue: jest.fn().mockImplementation(() => ({
      name: 'email-notifications',
      on: jest.fn(),
      add: jest.fn().mockResolvedValue({ id: 'mock-job-1' }),
      getJob: jest.fn().mockImplementation(async (id: string) => {
        if (id === 'not-found') return null;
        if (id === 'active-job') {
          return {
            id,
            name: 'send-assignment-email',
            getState: async () => 'active',
            attemptsMade: 1,
            opts: { attempts: 3 },
            data: { taskId: 't1' },
            returnvalue: null,
            failedReason: null,
            timestamp: Date.now(),
            processedOn: Date.now(),
            finishedOn: null,
          };
        }
        if (id === 'failed-job') {
          return {
            id,
            name: 'send-assignment-email',
            getState: async () => 'failed',
            attemptsMade: 3,
            opts: { attempts: 3 },
            data: { taskId: 't1' },
            returnvalue: null,
            failedReason: 'Rate limit exceeded',
            timestamp: Date.now(),
            processedOn: Date.now(),
            finishedOn: Date.now(),
          };
        }
        return {
          id,
          name: 'send-assignment-email',
          getState: async () => 'waiting',
          attemptsMade: 0,
          opts: { attempts: 3 },
          data: { taskId: 't1' },
          returnvalue: null,
          failedReason: null,
          timestamp: Date.now(),
          processedOn: null,
          finishedOn: null,
        };
      }),
      close: jest.fn().mockResolvedValue(undefined),
    })),
  };
});

describe('Deep Service Logic & Edge Cases', () => {
  describe('AuthService Edge Cases', () => {
    it('should throw ConflictError if user email exists', async () => {
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: 'u1' } as any);
      await expect(
        authService.register({
          email: 'dup@example.com',
          password: 'Password123!',
          name: 'Dup User',
          organizationName: 'Dup Org',
          organizationSlug: 'dup-slug',
        })
      ).rejects.toThrow(ConflictError);
    });

    it('should throw ConflictError if org slug exists', async () => {
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.organization, 'findUnique').mockResolvedValue({ id: 'o1' } as any);
      await expect(
        authService.register({
          email: 'new@example.com',
          password: 'Password123!',
          name: 'New User',
          organizationName: 'New Org',
          organizationSlug: 'dup-slug',
        })
      ).rejects.toThrow(ConflictError);
    });

    it('should throw UnauthorizedError when user is not found on login', async () => {
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      await expect(
        authService.login({ email: 'unknown@example.com', password: 'password' })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError when user has no active memberships', async () => {
      const passwordHash = await hashPassword('password123');
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash,
        memberships: [],
      } as any);

      await expect(
        authService.login({ email: 'user@example.com', password: 'password123' })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError when logging into non-member orgSlug', async () => {
      const passwordHash = await hashPassword('password123');
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash,
        memberships: [
          {
            orgId: 'org-1',
            role: Role.MEMBER,
            organization: { id: 'org-1', name: 'Org 1', slug: 'org-one' },
          },
        ],
      } as any);

      await expect(
        authService.login({
          email: 'user@example.com',
          password: 'password123',
          orgSlug: 'unrelated-org-slug',
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw BadRequestError on empty refresh token', async () => {
      await expect(authService.refresh('')).rejects.toThrow(BadRequestError);
      await expect(authService.logout('')).rejects.toThrow(BadRequestError);
    });

    it('should throw UnauthorizedError when refresh token does not exist', async () => {
      jest.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValue(null);
      await expect(authService.refresh('non-existent-token')).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError when refresh token is expired', async () => {
      const rawToken = 'expired-token';
      jest.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValue({
        id: 't-expired',
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() - 10000), // in the past
        revokedAt: null,
        user: { id: 'u1', email: 'u@e.com', memberships: [{ orgId: 'o1' }] },
      } as any);

      await expect(authService.refresh(rawToken)).rejects.toThrow(UnauthorizedError);
    });

    it('should handle logoutAll gracefully', async () => {
      jest.spyOn(prisma.refreshToken, 'updateMany').mockResolvedValue({ count: 3 } as any);
      await expect(authService.logoutAll('u1', 'o1')).resolves.not.toThrow();
    });
  });

  describe('ProjectService Edge Cases', () => {
    it('should throw NotFoundError if project does not exist', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(null);
      await expect(projectService.getProjectById(mockTenantA.id, 'missing-id')).rejects.toThrow(NotFoundError);
    });

    it('should throw NotFoundError if project is soft-deleted', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue({
        ...mockProjectA,
        deletedAt: new Date(),
      } as any);

      await expect(projectService.getProjectById(mockTenantA.id, mockProjectA.id)).rejects.toThrow(NotFoundError);
    });

    it('should update project fields', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectA as any);
      jest.spyOn(prisma.project, 'update').mockResolvedValue({
        ...mockProjectA,
        name: 'Updated Name',
      } as any);

      const updated = await projectService.updateProject(mockTenantA.id, mockProjectA.id, {
        name: 'Updated Name',
        description: 'New Description',
      });

      expect(updated.name).toBe('Updated Name');
    });
  });

  describe('TaskService Edge Cases', () => {
    it('should throw NotFoundError when creating task for non-existent project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(null);
      await expect(
        taskService.createTask(mockTenantA.id, mockAdminUserA.id, {
          projectId: 'missing-proj',
          title: 'Task in missing project',
        })
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw BadRequestError when creating task in deleted project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue({
        ...mockProjectA,
        deletedAt: new Date(),
      } as any);

      await expect(
        taskService.createTask(mockTenantA.id, mockAdminUserA.id, {
          projectId: mockProjectA.id,
          title: 'Task in deleted project',
        })
      ).rejects.toThrow(BadRequestError);
    });

    it('should list tasks with all filters (priority, assignee, date range)', async () => {
      jest.spyOn(prisma.task, 'count').mockResolvedValue(1);
      jest.spyOn(prisma.task, 'findMany').mockResolvedValue([mockTaskA] as any);

      const result = await taskService.listTasks(mockTenantA.id, {
        priority: TaskPriority.HIGH,
        assignee: mockMemberUserA.id,
        dueDateFrom: '2026-08-01',
        dueDateTo: '2026-08-31',
        page: 1,
        limit: 5,
      });

      expect(result.tasks.length).toBe(1);
      expect(result.pagination.total).toBe(1);
    });

    it('should search tasks with empty query returning standard list', async () => {
      jest.spyOn(prisma.task, 'count').mockResolvedValue(1);
      jest.spyOn(prisma.task, 'findMany').mockResolvedValue([mockTaskA] as any);

      const result = await taskService.searchTasks(mockTenantA.id, '', { page: 1, limit: 10 });
      expect(result.tasks.length).toBe(1);
    });

    it('should update task properties', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectA as any);
      jest.spyOn(prisma.task, 'update').mockResolvedValue({
        ...mockTaskA,
        title: 'Renamed Task',
        status: TaskStatus.DONE,
      } as any);

      const updated = await taskService.updateTask(mockTenantA.id, mockTaskA.id, {
        title: 'Renamed Task',
        status: TaskStatus.DONE,
        projectId: mockProjectA.id,
        dueDate: '2026-10-01T00:00:00.000Z',
      });

      expect(updated.title).toBe('Renamed Task');
    });

    it('should soft delete task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.task, 'update').mockResolvedValue({
        ...mockTaskA,
        deletedAt: new Date(),
      } as any);

      const res = await taskService.softDeleteTask(mockTenantA.id, mockTaskA.id);
      expect(res.message).toContain('soft-deleted');
    });

    it('should throw BadRequestError when assigning non-member user to task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.orgMember, 'findUnique').mockResolvedValue(null);

      await expect(
        taskService.assignUser(mockTenantA.id, mockTaskA.id, mockAdminUserA.id, 'outsider-user')
      ).rejects.toThrow(BadRequestError);
    });

    it('should handle already assigned user gracefully', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.orgMember, 'findUnique').mockResolvedValue({
        orgId: mockTenantA.id,
        userId: mockMemberUserA.id,
        user: mockMemberUserA,
      } as any);
      jest.spyOn(prisma.taskAssignment, 'findUnique').mockResolvedValue({
        id: 'assign-existing',
        taskId: mockTaskA.id,
        userId: mockMemberUserA.id,
      } as any);

      const result = await taskService.assignUser(mockTenantA.id, mockTaskA.id, mockAdminUserA.id, mockMemberUserA.id);
      expect(result.alreadyAssigned).toBe(true);
    });

    it('should unassign user or throw if not assigned', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.taskAssignment, 'findUnique').mockResolvedValueOnce(null);

      await expect(
        taskService.unassignUser(mockTenantA.id, mockTaskA.id, 'unassigned-user')
      ).rejects.toThrow(NotFoundError);

      jest.spyOn(prisma.taskAssignment, 'findUnique').mockResolvedValueOnce({ id: 'a1' } as any);
      jest.spyOn(prisma.taskAssignment, 'delete').mockResolvedValue({} as any);

      const res = await taskService.unassignUser(mockTenantA.id, mockTaskA.id, mockMemberUserA.id);
      expect(res.message).toContain('unassigned');
    });

    it('should handle bulk update status or reject empty taskIds', async () => {
      await expect(
        taskService.bulkUpdateStatus(mockTenantA.id, [], TaskStatus.DONE)
      ).rejects.toThrow(BadRequestError);

      jest.spyOn(prisma.task, 'findMany').mockResolvedValue([
        { id: mockTaskA.id, orgId: mockTenantA.id, deletedAt: null },
      ] as any);
      jest.spyOn(prisma.task, 'updateMany').mockResolvedValue({ count: 1 } as any);

      const bulkResult = await taskService.bulkUpdateStatus(mockTenantA.id, [mockTaskA.id], TaskStatus.DONE);
      expect(bulkResult.updatedCount).toBe(1);
    });

    it('should list task comments with pagination', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.comment, 'count').mockResolvedValue(2);
      jest.spyOn(prisma.comment, 'findMany').mockResolvedValue([
        { id: 'c1', content: 'First comment' },
        { id: 'c2', content: 'Second comment' },
      ] as any);

      const result = await taskService.listComments(mockTenantA.id, mockTaskA.id, { page: 1, limit: 10 });
      expect(result.comments.length).toBe(2);
      expect(result.pagination.total).toBe(2);
    });
  });

  describe('JobStatus Inspection Logic', () => {
    it('should return null for non-existent job', async () => {
      const status = await emailQueueService.getJobStatus('not-found');
      expect(status).toBeNull();
    });

    it('should return active status for active job', async () => {
      const status = await emailQueueService.getJobStatus('active-job');
      expect(status?.status).toBe('active');
    });

    it('should return failed status for failed job', async () => {
      const status = await emailQueueService.getJobStatus('failed-job');
      expect(status?.status).toBe('failed');
      expect(status?.failedReason).toBe('Rate limit exceeded');
    });
  });

  describe('Error Classes & Hierarchy', () => {
    it('should instantiate error classes with correct status codes', () => {
      const badReq = new BadRequestError('Bad input');
      expect(badReq.statusCode).toBe(400);

      const forbidden = new ForbiddenError('No access');
      expect(forbidden.statusCode).toBe(403);

      const crossTenant = new CrossTenantForbiddenError();
      expect(crossTenant.statusCode).toBe(403);
      expect(crossTenant.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');

      const validation = new ValidationError([{ field: 'name', message: 'required' }]);
      expect(validation.statusCode).toBe(422);

      const tooMany = new TooManyRequestsError();
      expect(tooMany.statusCode).toBe(429);
    });
  });
});

