import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import {
  mockAdminUserA,
  mockMemberUserA,
  mockProjectA,
  mockTaskA,
} from '../fixtures/testData';
import { getAuthHeader } from '../helpers/testHelpers';
import { TaskStatus } from '@prisma/client';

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
      add: jest.fn().mockResolvedValue({ id: 'mock-job-assignment-123' }),
      getJob: jest.fn().mockResolvedValue({
        id: 'job-123',
        name: 'send-assignment-email',
        getState: jest.fn().mockResolvedValue('completed'),
        attemptsMade: 1,
        opts: { attempts: 3 },
        data: { taskTitle: 'Build API Gateway' },
        returnvalue: { delivered: true },
        failedReason: null,
      }),
      close: jest.fn().mockResolvedValue(undefined),
    })),
  };
});

describe('Tasks Integration Tests', () => {
  const authHeader = getAuthHeader(mockAdminUserA);

  describe('POST /api/tasks', () => {
    it('should create a task in a tenant project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectA as any);
      jest.spyOn(prisma.task, 'create').mockResolvedValue({
        ...mockTaskA,
        title: 'Implement Database Migrations',
        project: { id: mockProjectA.id, name: mockProjectA.name },
        createdBy: { id: mockAdminUserA.id, name: mockAdminUserA.name, email: mockAdminUserA.email },
      } as any);

      const res = await request(app)
        .post('/api/tasks')
        .set(authHeader)
        .send({
          projectId: mockProjectA.id,
          title: 'Implement Database Migrations',
          description: 'Configure Prisma schema and foreign keys',
          status: TaskStatus.TODO,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('Implement Database Migrations');
    });
  });

  describe('GET /api/tasks', () => {
    it('should list tasks with filter parameters', async () => {
      jest.spyOn(prisma.task, 'count').mockResolvedValue(1);
      jest.spyOn(prisma.task, 'findMany').mockResolvedValue([mockTaskA] as any);

      const res = await request(app)
        .get('/api/tasks?status=IN_PROGRESS&page=1&limit=10')
        .set(authHeader);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.pagination).toBeDefined();
    });
  });

  describe('GET /api/tasks/search', () => {
    it('should perform full-text search on tasks', async () => {
      jest.spyOn(prisma, '$queryRaw')
        .mockResolvedValueOnce([mockTaskA] as any)
        .mockResolvedValueOnce([{ count: BigInt(1) }] as any);

      const res = await request(app)
        .get('/api/tasks/search?q=Gateway')
        .set(authHeader);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBe(1);
    });
  });

  describe('POST /api/tasks/:id/assign', () => {
    it('should assign member to task and dispatch email job', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.orgMember, 'findUnique').mockResolvedValue({
        orgId: mockAdminUserA.orgId,
        userId: mockMemberUserA.id,
        user: { id: mockMemberUserA.id, name: mockMemberUserA.name, email: mockMemberUserA.email },
      } as any);
      jest.spyOn(prisma.taskAssignment, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.taskAssignment, 'create').mockResolvedValue({
        id: 'assign-1',
        taskId: mockTaskA.id,
        userId: mockMemberUserA.id,
        user: mockMemberUserA,
      } as any);

      const res = await request(app)
        .post(`/api/tasks/${mockTaskA.id}/assign`)
        .set(authHeader)
        .send({ userId: mockMemberUserA.id });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.assignment).toBeDefined();
      expect(res.body.data.jobId).toBeDefined();
    });
  });

  describe('Comments Endpoints', () => {
    it('should add comment to task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskA as any);
      jest.spyOn(prisma.comment, 'create').mockResolvedValue({
        id: 'comment-1',
        taskId: mockTaskA.id,
        userId: mockAdminUserA.id,
        content: 'Review in progress',
        createdAt: new Date(),
        user: { id: mockAdminUserA.id, name: mockAdminUserA.name, email: mockAdminUserA.email },
      } as any);

      const res = await request(app)
        .post(`/api/tasks/${mockTaskA.id}/comments`)
        .set(authHeader)
        .send({ content: 'Review in progress' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.content).toBe('Review in progress');
    });
  });

  describe('GET /api/jobs/:id (Job status check)', () => {
    it('should fetch background job status', async () => {
      const res = await request(app)
        .get('/api/jobs/job-123')
        .set(authHeader);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe('job-123');
      expect(res.body.data.status).toBe('completed');
    });
  });
});

