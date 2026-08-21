import Redis, { RedisOptions } from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

export const redisConnectionOptions: RedisOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // Required for BullMQ
  enableReadyCheck: false,
  enableOfflineQueue: env.NODE_ENV !== 'test',
  lazyConnect: env.NODE_ENV === 'test',
  retryStrategy(times) {
    if (env.NODE_ENV === 'test') {
      return null; // Don't retry during test suite if Redis is unavailable
    }
    const delay = Math.min(times * 100, 3000);
    return delay;
  },
};

export const redisClient = new Redis(redisConnectionOptions);

redisClient.on('connect', () => {
  logger.info('Connected to Redis');
});

redisClient.on('error', (err) => {
  if (env.NODE_ENV !== 'test') {
    logger.error('Redis connection error:', err);
  }
});
