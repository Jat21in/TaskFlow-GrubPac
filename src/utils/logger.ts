import winston from 'winston';
import { env } from '../config/env';

const { combine, timestamp, printf, colorize, json } = winston.format;

const customFormat = printf(({ level, message, timestamp, ...meta }) => {
  const metaString = Object.keys(meta).length ? JSON.stringify(meta) : '';
  return `[${timestamp}] [${level}]: ${message} ${metaString}`;
});

export const logger = winston.createLogger({
  level: env.NODE_ENV === 'test' ? 'error' : env.NODE_ENV === 'development' ? 'debug' : 'info',
  format: env.NODE_ENV === 'production'
    ? combine(timestamp(), json())
    : combine(colorize(), timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), customFormat),
  transports: [
    new winston.transports.Console(),
  ],
});

