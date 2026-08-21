import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';
import { ApiErrorResponse } from '../types';

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): Response {
  if (err instanceof AppError) {
    const errorResponse: ApiErrorResponse = {
      error: err.message,
      code: err.code,
    };

    if (err.details) {
      errorResponse.details = err.details;
    }

    if (err.statusCode >= 500) {
      logger.error(`[${req.method}] ${req.originalUrl} - Server Error: ${err.message}`, { stack: err.stack });
    } else {
      logger.warn(`[${req.method}] ${req.originalUrl} - ${err.code} (${err.statusCode}): ${err.message}`);
    }

    return res.status(err.statusCode).json(errorResponse);
  }

  // Handle unexpected unhandled errors
  logger.error(`Unhandled Exception on [${req.method}] ${req.originalUrl}: ${err.message}`, { stack: err.stack });

  const response: ApiErrorResponse = {
    error: 'Internal Server Error',
    code: 'INTERNAL_SERVER_ERROR',
  };

  return res.status(500).json(response);
}

