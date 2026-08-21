import { Response } from 'express';
import { ApiResponse } from '../types';

export function sendSuccess<T>(
  res: Response,
  data?: T,
  statusCode = 200,
  message?: string,
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }
): Response {
  const payload: ApiResponse<T> = {
    success: true,
  };

  if (data !== undefined) {
    payload.data = data;
  }

  if (message) {
    payload.message = message;
  }

  if (pagination) {
    payload.pagination = pagination;
  }

  return res.status(statusCode).json(payload);
}

