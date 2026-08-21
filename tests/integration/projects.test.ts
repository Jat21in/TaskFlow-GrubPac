import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import {
  mockAdminUserA,
  mockMemberUserA,
  mockProjectA,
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

describe('Projects Integration Tests', () => {
  const adminHeader = getAuthHeader(mockAdminUserA);
  const memberHeader = getAuthHeader(mockMemberUserA);

  describe('POST /api/projects', () => {
    it('should create a new project for the tenant', async () => {
      jest.spyOn(prisma.project, 'create').mockResolvedValue({
        ...mockProjectA,
        name: 'New Mobile App',
        createdBy: { id: mockAdminUserA.id, name: mockAdminUserA.name, email: mockAdminUserA.email },
      } as any);

      const res = await request(app)
        .post('/api/projects')
        .set(adminHeader)
        .send({
          name: 'New Mobile App',
          description: 'Next-gen cross-platform app',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('New Mobile App');
    });
  });

  describe('GET /api/projects', () => {
    it('should list tenant projects with pagination', async () => {
      jest.spyOn(prisma.project, 'count').mockResolvedValue(1);
      jest.spyOn(prisma.project, 'findMany').mockResolvedValue([mockProjectA] as any);

      const res = await request(app)
        .get('/api/projects?page=1&limit=10')
        .set(adminHeader);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.total).toBe(1);
    });
  });

  describe('GET /api/projects/dashboard', () => {
    it('should aggregate task counts by status for tenant projects', async () => {
      jest.spyOn(prisma.task, 'groupBy').mockResolvedValue([
        { status: TaskStatus.TODO, _count: { id: 3 } },
        { status: TaskStatus.IN_PROGRESS, _count: { id: 5 } },
        { status: TaskStatus.REVIEW, _count: { id: 2 } },
        { status: TaskStatus.DONE, _count: { id: 8 } },
      ] as any);
      jest.spyOn(prisma.project, 'count').mockResolvedValue(4);

      const res = await request(app)
        .get('/api/projects/dashboard')
        .set(adminHeader);

      expect(res.status).toBe(200);
      expect(res.body.data.totalProjects).toBe(4);
      expect(res.body.data.totalTasks).toBe(18);
      expect(res.body.data.statusCounts.TODO).toBe(3);
      expect(res.body.data.statusCounts.IN_PROGRESS).toBe(5);
    });
  });

  describe('DELETE /api/projects/:id (Admin-only soft delete)', () => {
    it('should allow ORG_ADMIN to soft delete a project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectA as any);
      jest.spyOn(prisma, '$transaction').mockResolvedValue([{}, {}] as any);

      const res = await request(app)
        .delete(`/api/projects/${mockProjectA.id}`)
        .set(adminHeader);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should reject non-admin MEMBER with 403 Forbidden', async () => {
      const res = await request(app)
        .delete(`/api/projects/${mockProjectA.id}`)
        .set(memberHeader);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });
  });
});

