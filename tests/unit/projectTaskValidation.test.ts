import { createProjectSchema, updateProjectSchema } from '../../src/controllers/project.controller';
import {
  createTaskSchema,
  updateTaskSchema,
  taskFilterSchema,
  bulkUpdateTaskSchema,
} from '../../src/controllers/task.controller';
import { TaskPriority, TaskStatus } from '@prisma/client';

describe('Project & Task Validation Schemas', () => {
  describe('createProjectSchema', () => {
    it('should validate valid project input', () => {
      const valid = {
        name: 'Alpha Project',
        description: 'Detailed description of alpha project',
      };
      expect(createProjectSchema.safeParse(valid).success).toBe(true);
    });

    it('should reject empty project name', () => {
      const invalid = { name: '' };
      expect(createProjectSchema.safeParse(invalid).success).toBe(false);
    });
  });

  describe('createTaskSchema', () => {
    it('should validate valid task input with status and priority', () => {
      const valid = {
        projectId: 'project-uuid-123',
        title: 'Complete unit test suite',
        description: 'Ensure 80%+ coverage across modules',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        dueDate: '2026-09-01T00:00:00.000Z',
      };
      expect(createTaskSchema.safeParse(valid).success).toBe(true);
    });

    it('should reject missing projectId or title', () => {
      expect(createTaskSchema.safeParse({ title: 'Task without project' }).success).toBe(false);
      expect(createTaskSchema.safeParse({ projectId: 'project-1' }).success).toBe(false);
    });
  });

  describe('bulkUpdateTaskSchema', () => {
    it('should validate valid bulk status update', () => {
      const valid = {
        taskIds: ['task-1', 'task-2', 'task-3'],
        status: TaskStatus.DONE,
      };
      expect(bulkUpdateTaskSchema.safeParse(valid).success).toBe(true);
    });

    it('should reject empty taskIds array', () => {
      const invalid = {
        taskIds: [],
        status: TaskStatus.DONE,
      };
      expect(bulkUpdateTaskSchema.safeParse(invalid).success).toBe(false);
    });
  });
});

