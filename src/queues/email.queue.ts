import { Queue } from 'bullmq';
import { redisClient, redisConnectionOptions } from '../config/redis';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import {
  EMAIL_QUEUE_NAME,
  JOB_ASSIGNMENT_EMAIL,
  TaskAssignmentEmailJobData,
} from './queue.types';

export const emailQueue = new Queue<TaskAssignmentEmailJobData>(EMAIL_QUEUE_NAME, {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000, // 1st retry: 1s, 2nd retry: 2s, 3rd retry: 4s
    },
    removeOnComplete: {
      count: 1000, // keep latest 1000 completed jobs
    },
    removeOnFail: {
      count: 5000, // keep failed jobs for dead-letter analysis
    },
  },
});

// Attach error listener to prevent Node unhandled error events when Redis is disconnected
emailQueue.on('error', (err) => {
  if (env.NODE_ENV !== 'test') {
    logger.error('BullMQ Email Queue error:', err);
  }
});

export class EmailQueueService {
  /**
   * Enqueue task assignment email with 5-second deduplication.
   */
  async enqueueAssignmentEmail(data: TaskAssignmentEmailJobData): Promise<{ jobId?: string; deduped: boolean }> {
    const dedupWindow = env.ASSIGNMENT_DEDUPLICATION_WINDOW_SEC || 5;
    const dedupKey = `dedup:assignment:${data.taskId}:${data.assigneeId}`;

    try {
      if (redisClient.status === 'ready') {
        const isNew = await redisClient.set(dedupKey, '1', 'EX', dedupWindow, 'NX');

        if (!isNew) {
          logger.info(`[EmailQueue] Skipped duplicate assignment email for task '${data.taskId}' to user '${data.assigneeEmail}' within ${dedupWindow}s window.`);
          return { deduped: true };
        }
      }

      const job = await emailQueue.add(JOB_ASSIGNMENT_EMAIL, data, {
        jobId: `assign-${data.taskId}-${data.assigneeId}-${Date.now()}`,
      });

      logger.info(`[EmailQueue] Enqueued assignment email job '${job.id}' for task '${data.taskTitle}' to '${data.assigneeEmail}'.`);
      return { jobId: job.id, deduped: false };
    } catch (err: any) {
      logger.error(`[EmailQueue] Failed to enqueue assignment email: ${err.message}`);
      return { deduped: false };
    }
  }

  /**
   * Query status of a BullMQ job.
   */
  async getJobStatus(jobId: string) {
    try {
      const job = await emailQueue.getJob(jobId);

      if (!job) {
        return null;
      }

      const state = await job.getState();

      let status: 'pending' | 'active' | 'completed' | 'failed' = 'pending';
      if (state === 'active') {
        status = 'active';
      } else if (state === 'completed') {
        status = 'completed';
      } else if (state === 'failed') {
        status = 'failed';
      } else {
        status = 'pending';
      }

      return {
        id: job.id,
        name: job.name,
        status,
        rawState: state,
        attemptsMade: job.attemptsMade,
        maxAttempts: job.opts.attempts || 3,
        data: job.data,
        returnvalue: job.returnvalue,
        failedReason: job.failedReason,
        timestamp: job.timestamp,
        processedOn: job.processedOn,
        finishedOn: job.finishedOn,
      };
    } catch {
      return null;
    }
  }
}

export const emailQueueService = new EmailQueueService();
