import { Request, Response, NextFunction } from 'express';
import { emailQueueService } from '../queues/email.queue';
import { NotFoundError } from '../utils/errors';
import { sendSuccess } from '../utils/response';

export class JobController {
  /**
   * Get job status and metadata by ID.
   */
  async getStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const jobStatus = await emailQueueService.getJobStatus(id);

      if (!jobStatus) {
        throw new NotFoundError(`Job with ID '${id}' not found`);
      }

      return sendSuccess(res, {
        id: jobStatus.id,
        status: jobStatus.status,
        name: jobStatus.name,
        attemptsMade: jobStatus.attemptsMade,
        maxAttempts: jobStatus.maxAttempts,
        metadata: {
          taskId: jobStatus.data?.taskId,
          taskTitle: jobStatus.data?.taskTitle,
          assigneeEmail: jobStatus.data?.assigneeEmail,
          projectName: jobStatus.data?.projectName,
        },
        result: jobStatus.returnvalue,
        failedReason: jobStatus.failedReason,
        timestamps: {
          created: jobStatus.timestamp ? new Date(jobStatus.timestamp).toISOString() : null,
          processed: jobStatus.processedOn ? new Date(jobStatus.processedOn).toISOString() : null,
          finished: jobStatus.finishedOn ? new Date(jobStatus.finishedOn).toISOString() : null,
        },
      }, 200);
    } catch (error) {
      next(error);
    }
  }
}

export const jobController = new JobController();

