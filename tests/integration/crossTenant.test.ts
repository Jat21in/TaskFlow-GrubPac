import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import {
  mockAdminUserA,
  mockAdminUserB,
  mockProjectA,
  mockProjectB,
  mockTaskA,
  mockTaskB,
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

describe('Cross-Tenant Data Isolation Tests (Strict 403 Forbidden)', () => {
  const authHeaderTenantA = getAuthHeader(mockAdminUserA);
  const authHeaderTenantB = getAuthHeader(mockAdminUserB);

  describe('Project Cross-Tenant Access', () => {
    it('should return 403 Forbidden when Tenant A tries to GET Tenant B project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectB as any);

      const res = await request(app)
        .get(`/api/projects/${mockProjectB.id}`)
        .set(authHeaderTenantA);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
      expect(res.body.error).toContain('Forbidden: Cross-tenant access is strictly prohibited');
      // Verify no sensitive project name or description leaked
      expect(res.body.data).toBeUndefined();
    });

    it('should return 403 Forbidden when Tenant A tries to UPDATE Tenant B project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectB as any);

      const res = await request(app)
        .put(`/api/projects/${mockProjectB.id}`)
        .set(authHeaderTenantA)
        .send({ name: 'Hacked Project Name' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });

    it('should return 403 Forbidden when Tenant A tries to DELETE Tenant B project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectB as any);

      const res = await request(app)
        .delete(`/api/projects/${mockProjectB.id}`)
        .set(authHeaderTenantA);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });
  });

  describe('Task Cross-Tenant Access', () => {
    it('should return 403 Forbidden when Tenant A tries to GET Tenant B task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskB as any);

      const res = await request(app)
        .get(`/api/tasks/${mockTaskB.id}`)
        .set(authHeaderTenantA);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });

    it('should return 403 Forbidden when Tenant A tries to UPDATE Tenant B task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskB as any);

      const res = await request(app)
        .put(`/api/tasks/${mockTaskB.id}`)
        .set(authHeaderTenantA)
        .send({ title: 'Unauthorized Modification' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });

    it('should return 403 Forbidden when Tenant A tries to ASSIGN user to Tenant B task', async () => {
      jest.spyOn(prisma.task, 'findUnique').mockResolvedValue(mockTaskB as any);

      const res = await request(app)
        .post(`/api/tasks/${mockTaskB.id}/assign`)
        .set(authHeaderTenantA)
        .send({ userId: mockAdminUserA.id });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });

    it('should return 403 Forbidden when Tenant A attempts bulk update on Tenant B task IDs', async () => {
      jest.spyOn(prisma.task, 'findMany').mockResolvedValue([
        { id: mockTaskA.id, orgId: mockAdminUserA.orgId, deletedAt: null },
        { id: mockTaskB.id, orgId: mockAdminUserB.orgId, deletedAt: null },
      ] as any);

      const res = await request(app)
        .post('/api/tasks/bulk/update')
        .set(authHeaderTenantA)
        .send({
          taskIds: [mockTaskA.id, mockTaskB.id],
          status: TaskStatus.DONE,
        });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN_CROSS_TENANT_ACCESS');
    });
  });

  describe('Legitimate Same-Tenant Access', () => {
    it('should permit Tenant A to access its own project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectA as any);

      const res = await request(app)
        .get(`/api/projects/${mockProjectA.id}`)
        .set(authHeaderTenantA);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(mockProjectA.id);
    });

    it('should permit Tenant B to access its own project', async () => {
      jest.spyOn(prisma.project, 'findUnique').mockResolvedValue(mockProjectB as any);

      const res = await request(app)
        .get(`/api/projects/${mockProjectB.id}`)
        .set(authHeaderTenantB);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(mockProjectB.id);
    });
  });
});

