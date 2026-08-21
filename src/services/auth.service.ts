import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { hashPassword, verifyPassword } from '../utils/password';
import { generateTokens, hashToken } from '../utils/tokens';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors';
import { AuthTokens } from '../types';

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  organizationName: string;
  organizationSlug: string;
}

export interface LoginInput {
  email: string;
  password: string;
  orgSlug?: string;
}

export class AuthService {
  /**
   * Register a new user and create their initial organization with ORG_ADMIN role.
   */
  async register(input: RegisterInput) {
    const existingUser = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictError('A user with this email address already exists');
    }

    const existingOrg = await prisma.organization.findUnique({
      where: { slug: input.organizationSlug.toLowerCase() },
    });

    if (existingOrg) {
      throw new ConflictError('An organization with this slug already exists');
    }

    const passwordHash = await hashPassword(input.password);

    // Atomically create Organization, User, OrgMember, and initial RefreshToken
    const result = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: input.organizationName,
          slug: input.organizationSlug.toLowerCase(),
        },
      });

      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          name: input.name,
          passwordHash,
        },
      });

      const member = await tx.orgMember.create({
        data: {
          orgId: org.id,
          userId: user.id,
          role: Role.ORG_ADMIN,
        },
      });

      const tokens = generateTokens({
        userId: user.id,
        orgId: org.id,
        role: member.role,
        email: user.email,
      });

      const tokenHash = hashToken(tokens.refreshToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      await tx.refreshToken.create({
        data: {
          tokenHash,
          userId: user.id,
          orgId: org.id,
          expiresAt,
        },
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
        },
        role: member.role,
        tokens,
      };
    });

    return result;
  }

  /**
   * Authenticate user credentials and issue scoped access and refresh tokens.
   */
  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: {
        memberships: {
          include: {
            organization: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.memberships || user.memberships.length === 0) {
      throw new UnauthorizedError('User does not belong to any active organization');
    }

    let targetMembership = user.memberships[0];

    if (input.orgSlug) {
      const found = user.memberships.find(
        (m) => m.organization.slug.toLowerCase() === input.orgSlug?.toLowerCase()
      );
      if (!found) {
        throw new UnauthorizedError(`User is not a member of organization '${input.orgSlug}'`);
      }
      targetMembership = found;
    }

    const tokens = generateTokens({
      userId: user.id,
      orgId: targetMembership.orgId,
      role: targetMembership.role,
      email: user.email,
    });

    const tokenHash = hashToken(tokens.refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await prisma.refreshToken.create({
      data: {
        tokenHash,
        userId: user.id,
        orgId: targetMembership.orgId,
        expiresAt,
      },
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      organization: {
        id: targetMembership.organization.id,
        name: targetMembership.organization.name,
        slug: targetMembership.organization.slug,
      },
      role: targetMembership.role,
      tokens,
    };
  }

  /**
   * Rotate refresh token and issue new access & refresh token pair.
   * Detects reuse of revoked tokens for theft mitigation.
   */
  async refresh(rawRefreshToken: string): Promise<AuthTokens> {
    if (!rawRefreshToken) {
      throw new BadRequestError('Refresh token is required');
    }

    const tokenHash = hashToken(rawRefreshToken);

    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            memberships: true,
          },
        },
      },
    });

    if (!storedToken) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Token reuse detection: if a revoked token is used, suspect theft and invalidate all sessions
    if (storedToken.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: {
          userId: storedToken.userId,
          orgId: storedToken.orgId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
      throw new UnauthorizedError('Revoked refresh token presented. All active sessions invalidated for security.');
    }

    if (storedToken.expiresAt < new Date()) {
      throw new UnauthorizedError('Refresh token has expired');
    }

    const membership = storedToken.user.memberships.find(
      (m) => m.orgId === storedToken.orgId
    );

    if (!membership) {
      throw new UnauthorizedError('User membership is no longer active in this organization');
    }

    const newTokens = generateTokens({
      userId: storedToken.userId,
      orgId: storedToken.orgId,
      role: membership.role,
      email: storedToken.user.email,
    });

    const newHash = hashToken(newTokens.refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Atomically revoke the old token and insert the rotated token
    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: {
          revokedAt: new Date(),
          replacedByToken: newHash,
        },
      }),
      prisma.refreshToken.create({
        data: {
          tokenHash: newHash,
          userId: storedToken.userId,
          orgId: storedToken.orgId,
          expiresAt,
        },
      }),
    ]);

    return newTokens;
  }

  /**
   * Revoke a single refresh token (single logout).
   */
  async logout(rawRefreshToken: string): Promise<void> {
    if (!rawRefreshToken) {
      throw new BadRequestError('Refresh token is required');
    }

    const tokenHash = hashToken(rawRefreshToken);

    await prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  /**
   * Revoke all active refresh tokens for the user in the organization (global logout).
   */
  async logoutAll(userId: string, orgId: string): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: {
        userId,
        orgId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }
}

export const authService = new AuthService();

