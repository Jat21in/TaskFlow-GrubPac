import { generateTokens } from '../../src/utils/tokens';
import { Role } from '@prisma/client';

export function getTestAuthToken(user: {
  id: string;
  orgId: string;
  role: Role;
  email: string;
}): string {
  const tokens = generateTokens({
    userId: user.id,
    orgId: user.orgId,
    role: user.role,
    email: user.email,
  });
  return tokens.accessToken;
}

export function getAuthHeader(user: {
  id: string;
  orgId: string;
  role: Role;
  email: string;
}): { Authorization: string } {
  return {
    Authorization: `Bearer ${getTestAuthToken(user)}`,
  };
}

