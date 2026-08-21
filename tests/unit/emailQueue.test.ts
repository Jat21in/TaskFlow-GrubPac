import { EMAIL_QUEUE_NAME } from '../../src/queues/queue.types';

// Mock BullMQ and ioredis for unit tests so they execute fast and isolated without network dependencies
jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    status: 'ready',
    on: jest.fn(),
    set: jest.fn().mockResolvedValue('OK'),
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
    quit: jest.fn().mockResolvedValue('OK'),
  }));
});

jest.mock('bullmq', () => {
  return {
    Queue: jest.fn().mockImplementation((name: string, opts: any) => ({
      name,
      opts,
      defaultJobOptions: opts?.defaultJobOptions || {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnFail: { count: 5000 },
        removeOnComplete: { count: 1000 },
      },
      on: jest.fn(),
      add: jest.fn().mockResolvedValue({ id: 'mock-job-123' }),
      getJob: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    })),
    Worker: jest.fn().mockImplementation((name: string, processor: any) => ({
      name,
      processor,
      on: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    })),
  };
});

import { emailQueue, emailQueueService } from '../../src/queues/email.queue';
import { emailService } from '../../src/services/email.service';

describe('Background Queue & Email Unit Tests', () => {
  describe('Email Queue Configuration', () => {
    it('should have correct queue name', () => {
      expect(emailQueue.name).toBe(EMAIL_QUEUE_NAME);
    });

    it('should have 3 retry attempts and exponential backoff configuration', () => {
      const defaultOpts = emailQueue.defaultJobOptions;
      expect(defaultOpts.attempts).toBe(3);
      expect(defaultOpts.backoff).toEqual({
        type: 'exponential',
        delay: 1000,
      });
      expect(defaultOpts.removeOnFail).toEqual({ count: 5000 });
    });
  });

  describe('Email Queue Service', () => {
    it('should enqueue an assignment email job', async () => {
      const mockJobData = {
        taskId: 'task-1234',
        taskTitle: 'Integrate Redis Queue',
        assigneeId: 'user-5678',
        assigneeName: 'Alice Smith',
        assigneeEmail: 'alice@acme.com',
        assignedById: 'admin-1',
        assignedByName: 'Admin User',
        projectName: 'Customer Portal Redesign',
        dueDate: '2026-09-01T00:00:00.000Z',
        orgId: 'org-acme',
      };

      const result = await emailQueueService.enqueueAssignmentEmail(mockJobData);
      expect(result.deduped).toBe(false);
      expect(result.jobId).toBe('mock-job-123');
    });
  });

  describe('Email Service Delivery Simulation', () => {
    it('should format and simulate sending assignment email', async () => {
      const mockJobData = {
        taskId: 'task-1234',
        taskTitle: 'Integrate Redis Queue',
        assigneeId: 'user-5678',
        assigneeName: 'Alice Smith',
        assigneeEmail: 'alice@acme.com',
        assignedById: 'admin-1',
        assignedByName: 'Admin User',
        projectName: 'Customer Portal Redesign',
        dueDate: '2026-09-01T00:00:00.000Z',
        orgId: 'org-acme',
      };

      const result = await emailService.sendAssignmentEmail(mockJobData);
      expect(result.delivered).toBe(true);
      expect(result.timestamp).toBeDefined();
    });
  });
});
