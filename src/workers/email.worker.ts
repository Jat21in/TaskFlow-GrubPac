import { Job, Worker } from 'bullmq';
import { redisConnectionOptions } from '../config/redis';
import { emailService } from '../services/email.service';
import { logger } from '../utils/logger';
import {
  EMAIL_QUEUE_NAME,
  JOB_ASSIGNMENT_EMAIL,
  TaskAssignmentEmailJobData,
} from '../queues/queue.types';

export function createEmailWorker(): Worker<TaskAssignmentEmailJobData> {
  const worker = new Worker<TaskAssignmentEmailJobData>(
    EMAIL_QUEUE_NAME,
    async (job: Job<TaskAssignmentEmailJobData>) => {
      logger.info(`[Worker:Email] Processing job ${job.id} (Attempt ${job.attemptsMade + 1}/${job.opts.attempts || 3})`);

      if (job.name === JOB_ASSIGNMENT_EMAIL) {
        const result = await emailService.sendAssignmentEmail(job.data);
        return result;
      }

      logger.warn(`[Worker:Email] Unknown job type: ${job.name}`);
      return { skipped: true };
    },
    {
      connection: redisConnectionOptions,
      concurrency: 5,
    }
  );

  worker.on('completed', (job) => {
    logger.info(`[Worker:Email] Job ${job.id} completed successfully.`);
  });

  worker.on('failed', (job, err) => {
    if (job) {
      logger.error(`[Worker:Email] Job ${job.id} failed (Attempt ${job.attemptsMade}/${job.opts.attempts || 3}): ${err.message}`);
      if (job.attemptsMade >= (job.opts.attempts || 3)) {
        logger.error(`[Worker:Email] Job ${job.id} moved to dead-letter state after reaching maximum retry limit.`);
      }
    } else {
      logger.error(`[Worker:Email] Worker error: ${err.message}`);
    }
  });

  return worker;
}

