export interface TaskAssignmentEmailJobData {
  taskId: string;
  taskTitle: string;
  assigneeId: string;
  assigneeName: string;
  assigneeEmail: string;
  assignedById: string;
  assignedByName?: string;
  projectName: string;
  dueDate?: string | null;
  orgId: string;
}

export const EMAIL_QUEUE_NAME = 'email-notifications';
export const JOB_ASSIGNMENT_EMAIL = 'send-assignment-email';

