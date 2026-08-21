import request from 'supertest';
import { app } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import { hashPassword } from '../../src/utils/password';
import { hashToken } from '../../src/utils/tokens';
import { Role } from '@prisma/client';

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

describe('Auth Integration Tests', () => {
  describe('POST /api/auth/register', () => {
    it('should register a new user and organization', async () => {
      const uniqueSuffix = Date.now();
      const payload = {
        email: `newuser${uniqueSuffix}@example.com`,
        password: 'Password123!',
        name: 'New User',
        organizationName: 'New Org',
        organizationSlug: `new-org-${uniqueSuffix}`,
      };

      // Mock prisma lookups & transaction
      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.organization, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma, '$transaction').mockImplementation(async (callback: any) => {
        const tx = {
          organization: {
            create: jest.fn().mockResolvedValue({ id: 'org-new-1', name: payload.organizationName, slug: payload.organizationSlug }),
          },
          user: {
            create: jest.fn().mockResolvedValue({ id: 'user-new-1', email: payload.email, name: payload.name }),
          },
          orgMember: {
            create: jest.fn().mockResolvedValue({ role: Role.ORG_ADMIN }),
          },
          refreshToken: {
            create: jest.fn().mockResolvedValue({ id: 'token-1' }),
          },
        };
        return callback(tx);
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(payload.email);
      expect(res.body.data.organization.slug).toBe(payload.organizationSlug);
      expect(res.body.data.tokens.accessToken).toBeDefined();
      expect(res.body.data.tokens.refreshToken).toBeDefined();
    });

    it('should return 422 if payload fails Zod validation', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'invalid-email',
          password: 'short',
        });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login existing user with valid credentials', async () => {
      const passwordHash = await hashPassword('ValidPass123!');
      const mockUser: any = {
        id: 'user-1',
        email: 'user@example.com',
        name: 'Existing User',
        passwordHash,
        memberships: [
          {
            orgId: 'org-1',
            role: Role.ORG_ADMIN,
            organization: {
              id: 'org-1',
              name: 'Existing Org',
              slug: 'existing-org',
            },
          },
        ],
      };

      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);
      jest.spyOn(prisma.refreshToken, 'create').mockResolvedValue({} as any);

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'user@example.com',
          password: 'ValidPass123!',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.tokens.accessToken).toBeDefined();
    });

    it('should return 401 on invalid password', async () => {
      const passwordHash = await hashPassword('CorrectPassword123!');
      const mockUser: any = {
        id: 'user-1',
        email: 'user@example.com',
        name: 'Existing User',
        passwordHash,
        memberships: [],
      };

      jest.spyOn(prisma.user, 'findUnique').mockResolvedValue(mockUser);

      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'user@example.com',
          password: 'WrongPassword123!',
        });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should rotate valid refresh token', async () => {
      const rawToken = 'valid_raw_refresh_token_string_123';
      const storedToken: any = {
        id: 'token-db-1',
        tokenHash: hashToken(rawToken),
        userId: 'user-1',
        orgId: 'org-1',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: null,
        user: {
          id: 'user-1',
          email: 'user@example.com',
          memberships: [{ orgId: 'org-1', role: Role.MEMBER }],
        },
      };

      jest.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValue(storedToken);
      jest.spyOn(prisma, '$transaction').mockResolvedValue([{}, {}] as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: rawToken });

      expect(res.status).toBe(200);
      expect(res.body.data.tokens.accessToken).toBeDefined();
      expect(res.body.data.tokens.refreshToken).toBeDefined();
    });

    it('should detect reuse of revoked token and return 401', async () => {
      const rawToken = 'stolen_revoked_token_123';
      const revokedToken: any = {
        id: 'token-stolen-1',
        tokenHash: hashToken(rawToken),
        userId: 'user-1',
        orgId: 'org-1',
        expiresAt: new Date(Date.now() + 86400000),
        revokedAt: new Date(), // Already revoked!
        user: { id: 'user-1', email: 'user@example.com', memberships: [] },
      };

      jest.spyOn(prisma.refreshToken, 'findUnique').mockResolvedValue(revokedToken);
      jest.spyOn(prisma.refreshToken, 'updateMany').mockResolvedValue({ count: 2 } as any);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: rawToken });

      expect(res.status).toBe(401);
      expect(res.body.error).toContain('Revoked refresh token presented');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should revoke the active refresh token', async () => {
      jest.spyOn(prisma.refreshToken, 'updateMany').mockResolvedValue({ count: 1 } as any);

      const res = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken: 'some_token_to_logout' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});

