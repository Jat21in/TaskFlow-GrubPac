import { Role } from '@prisma/client';

export interface JwtPayload {
  userId: string;
  orgId: string;
  role: Role;
  email: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface AuthenticatedUser {
  userId: string;
  orgId: string;
  role: Role;
  email: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ApiErrorResponse {
  error: string;
  code: string;
  details?: any;
}

