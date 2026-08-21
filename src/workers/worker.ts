import { createEmailWorker } from './email.worker';
import { logger } from '../utils/logger';
import { env } from '../config/env';

logger.info(`🛠️ Starting TaskFlow Background Worker in ${env.NODE_ENV} mode...`);

const emailWorker = createEmailWorker();

const shutdownWorker = async (signal: string) => {
  logger.info(`Received ${signal}. Closing workers gracefully...`);
  await emailWorker.close();
  logger.info('Workers closed. Exiting process.');
  process.exit(0);
};

process.on('SIGTERM', () => shutdownWorker('SIGTERM'));
process.on('SIGINT', () => shutdownWorker('SIGINT'));

