import { Role, TaskPriority, TaskStatus } from '@prisma/client';

export const mockTenantA = {
  id: 'org-acme-1111',
  name: 'Acme Corporation',
  slug: 'acme-corp',
};

export const mockTenantB = {
  id: 'org-stark-2222',
  name: 'Stark Industries',
  slug: 'stark-industries',
};

export const mockAdminUserA = {
  id: 'user-acme-admin-1',
  email: 'admin@acme.com',
  name: 'Acme Admin',
  role: Role.ORG_ADMIN,
  orgId: mockTenantA.id,
};

export const mockMemberUserA = {
  id: 'user-acme-member-1',
  email: 'alice@acme.com',
  name: 'Alice Smith',
  role: Role.MEMBER,
  orgId: mockTenantA.id,
};

export const mockAdminUserB = {
  id: 'user-stark-admin-1',
  email: 'admin@stark.com',
  name: 'Stark Admin',
  role: Role.ORG_ADMIN,
  orgId: mockTenantB.id,
};

export const mockMemberUserB = {
  id: 'user-stark-member-1',
  email: 'tony@stark.com',
  name: 'Tony Stark',
  role: Role.MEMBER,
  orgId: mockTenantB.id,
};

export const mockProjectA = {
  id: 'project-acme-001',
  orgId: mockTenantA.id,
  name: 'Portal Redesign',
  description: 'Acme customer portal redesign',
  createdById: mockAdminUserA.id,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const mockProjectB = {
  id: 'project-stark-002',
  orgId: mockTenantB.id,
  name: 'Mark 85 Suit Telemetry',
  description: 'Stark nanotech project',
  createdById: mockAdminUserB.id,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const mockTaskA = {
  id: 'task-acme-001',
  orgId: mockTenantA.id,
  projectId: mockProjectA.id,
  title: 'Build API Gateway',
  description: 'Implement JWT authentication and rate limiting',
  status: TaskStatus.IN_PROGRESS,
  priority: TaskPriority.HIGH,
  dueDate: new Date(Date.now() + 86400000 * 3),
  createdById: mockAdminUserA.id,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

export const mockTaskB = {
  id: 'task-stark-002',
  orgId: mockTenantB.id,
  projectId: mockProjectB.id,
  title: 'Calibrate Arc Reactor',
  description: 'Run nanosecond harmonics telemetry',
  status: TaskStatus.DONE,
  priority: TaskPriority.URGENT,
  dueDate: new Date(Date.now() + 86400000 * 5),
  createdById: mockAdminUserB.id,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

