import { env } from '../config/env';
import { redisClient } from '../config/redis';
import { TaskAssignmentEmailJobData } from '../queues/queue.types';
import { logger } from '../utils/logger';

export class EmailService {
  /**
   * Check and increment global email rate limit (50 emails/minute).
   */
  private async checkRateLimit(): Promise<boolean> {
    const key = 'ratelimit:emails:global';
    const limit = env.EMAIL_RATE_LIMIT_PER_MINUTE || 50;

    // If Redis is not connected or in test mode, permit email to prevent hanging
    if (redisClient.status !== 'ready') {
      return true;
    }

    try {
      const current = await redisClient.incr(key);
      if (current === 1) {
        await redisClient.expire(key, 60); // 1 minute window
      }

      if (current > limit) {
        logger.warn(`[EmailService] Global email rate limit exceeded (${current}/${limit} per min).`);
        return false;
      }
      return true;
    } catch {
      // If Redis check fails, permit email to avoid dropping notifications
      return true;
    }
  }

  /**
   * Render HTML email template for task assignment.
   */
  private renderAssignmentTemplate(data: TaskAssignmentEmailJobData): { subject: string; body: string } {
    const subject = `[TaskFlow] New Task Assigned: ${data.taskTitle}`;
    const dueDateText = data.dueDate ? new Date(data.dueDate).toDateString() : 'No due date set';
    const assigner = data.assignedByName || 'A project administrator';

    const body = `
      ==================================================
      TASKFLOW NOTIFICATION
      ==================================================
      Hello ${data.assigneeName},

      You have been assigned to a task on TaskFlow:

      📌 Task:        ${data.taskTitle}
      📁 Project:     ${data.projectName}
      📅 Due Date:    ${dueDateText}
      👤 Assigned By: ${assigner}

      Please log in to your TaskFlow dashboard to review and manage this task.

      Best regards,
      The TaskFlow Team
      ==================================================
    `.trim();

    return { subject, body };
  }

  /**
   * Process and send task assignment email.
   */
  async sendAssignmentEmail(data: TaskAssignmentEmailJobData): Promise<{ delivered: boolean; timestamp: string }> {
    const isAllowed = await this.checkRateLimit();
    if (!isAllowed) {
      throw new Error('Global email rate limit exceeded (50 emails/min). Job will retry.');
    }

    const { subject, body } = this.renderAssignmentTemplate(data);

    // In production, integrate Nodemailer, SendGrid, or AWS SES
    // For TaskFlow backend, log complete email payload for audit & tracing
    logger.info(`📧 [EmailService] Sending email to <${data.assigneeEmail}> from <${env.EMAIL_FROM}>`);
    logger.info(`📧 [EmailService] Subject: "${subject}"`);
    logger.info(`📧 [EmailService] Content:\n${body}`);

    return {
      delivered: true,
      timestamp: new Date().toISOString(),
    };
  }
}

export const emailService = new EmailService();
