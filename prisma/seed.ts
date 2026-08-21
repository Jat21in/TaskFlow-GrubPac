import { PrismaClient, Role, TaskStatus, TaskPriority } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Clean existing data in reverse order of dependencies
  await prisma.comment.deleteMany({});
  await prisma.taskAssignment.deleteMany({});
  await prisma.task.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.refreshToken.deleteMany({});
  await prisma.orgMember.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.organization.deleteMany({});

  console.log('🧹 Cleaned existing database records.');

  // Password hashes with bcrypt cost 12
  const adminPassword = await bcrypt.hash('Admin123!', 12);
  const userPassword = await bcrypt.hash('User123!', 12);
  const starkPassword = await bcrypt.hash('Jarvis123!', 12);

  // ----------------------------------------------------
  // 1. Create Organizations
  // ----------------------------------------------------
  const acmeOrg = await prisma.organization.create({
    data: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
    },
  });

  const starkOrg = await prisma.organization.create({
    data: {
      name: 'Stark Industries',
      slug: 'stark-industries',
    },
  });

  console.log('🏢 Created Organizations: Acme Corp & Stark Industries');

  // ----------------------------------------------------
  // 2. Create Users
  // ----------------------------------------------------
  const adminAcme = await prisma.user.create({
    data: {
      email: 'admin@acme.com',
      name: 'Acme Admin',
      passwordHash: adminPassword,
    },
  });

  const aliceAcme = await prisma.user.create({
    data: {
      email: 'alice@acme.com',
      name: 'Alice Smith',
      passwordHash: userPassword,
    },
  });

  const bobAcme = await prisma.user.create({
    data: {
      email: 'bob@acme.com',
      name: 'Bob Johnson',
      passwordHash: userPassword,
    },
  });

  const adminStark = await prisma.user.create({
    data: {
      email: 'admin@stark.com',
      name: 'Stark Admin',
      passwordHash: adminPassword,
    },
  });

  const tonyStark = await prisma.user.create({
    data: {
      email: 'tony@stark.com',
      name: 'Tony Stark',
      passwordHash: starkPassword,
    },
  });

  const pepperStark = await prisma.user.create({
    data: {
      email: 'pepper@stark.com',
      name: 'Pepper Potts',
      passwordHash: userPassword,
    },
  });

  console.log('👥 Created 6 Users with bcrypt cost 12 passwords');

  // ----------------------------------------------------
  // 3. Create Org Members (RBAC)
  // ----------------------------------------------------
  await prisma.orgMember.createMany({
    data: [
      { orgId: acmeOrg.id, userId: adminAcme.id, role: Role.ORG_ADMIN },
      { orgId: acmeOrg.id, userId: aliceAcme.id, role: Role.MEMBER },
      { orgId: acmeOrg.id, userId: bobAcme.id, role: Role.MEMBER },
      { orgId: starkOrg.id, userId: adminStark.id, role: Role.ORG_ADMIN },
      { orgId: starkOrg.id, userId: tonyStark.id, role: Role.ORG_ADMIN },
      { orgId: starkOrg.id, userId: pepperStark.id, role: Role.MEMBER },
    ],
  });

  console.log('🔐 Assigned Users to Organizations with Roles (ORG_ADMIN, MEMBER)');

  // ----------------------------------------------------
  // 4. Create Projects
  // ----------------------------------------------------
  const acmeProject1 = await prisma.project.create({
    data: {
      orgId: acmeOrg.id,
      name: 'Customer Portal Redesign',
      description: 'Revamping the core customer self-service dashboard with modern UI and authentication.',
      createdById: adminAcme.id,
    },
  });

  const acmeProject2 = await prisma.project.create({
    data: {
      orgId: acmeOrg.id,
      name: 'Mobile App v2',
      description: 'Cross-platform mobile application development for Android and iOS.',
      createdById: aliceAcme.id,
    },
  });

  const starkProject1 = await prisma.project.create({
    data: {
      orgId: starkOrg.id,
      name: 'Mark 85 Armor Diagnostics',
      description: 'Nanotech telemetry and real-time power distribution monitoring system.',
      createdById: tonyStark.id,
    },
  });

  const starkProject2 = await prisma.project.create({
    data: {
      orgId: starkOrg.id,
      name: 'Arc Reactor Clean Energy Grid',
      description: 'Metropolitan renewable power grid integration and safety protocols.',
      createdById: adminStark.id,
    },
  });

  console.log('📁 Created 4 Projects across both Organizations');

  // ----------------------------------------------------
  // 5. Create Tasks with Various Statuses and Priorities
  // ----------------------------------------------------
  const task1 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject1.id,
      title: 'Design high-fidelity UI wireframes in Figma',
      description: 'Complete Figma designs for login, onboarding, and dashboard overview screens.',
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() + 86400000 * 2),
      createdById: adminAcme.id,
    },
  });

  const task2 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject1.id,
      title: 'Implement JWT dual-token authentication backend',
      description: 'Develop endpoints for registration, login, refresh rotation, and logout with bcrypt cost 12.',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.URGENT,
      dueDate: new Date(Date.now() + 86400000 * 4),
      createdById: aliceAcme.id,
    },
  });

  const task3 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject1.id,
      title: 'Setup PostgreSQL schema and migration scripts',
      description: 'Configure Prisma schema, multi-tenant indexes, and GIN full-text search.',
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() + 86400000 * 1),
      createdById: adminAcme.id,
    },
  });

  const task4 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject1.id,
      title: 'Write automated integration test suite',
      description: 'Cover auth flows, CRUD endpoints, and cross-tenant 403 authorization isolation.',
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      dueDate: new Date(Date.now() + 86400000 * 7),
      createdById: bobAcme.id,
    },
  });

  const task5 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject2.id,
      title: 'Configure React Native push notification service',
      description: 'Integrate Firebase Cloud Messaging for cross-platform background alerts.',
      status: TaskStatus.REVIEW,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() + 86400000 * 5),
      createdById: aliceAcme.id,
    },
  });

  const task6 = await prisma.task.create({
    data: {
      orgId: acmeOrg.id,
      projectId: acmeProject2.id,
      title: 'Optimize API response caching with Redis',
      description: 'Cache frequent project queries to reduce database latency below 20ms.',
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      dueDate: new Date(Date.now() + 86400000 * 10),
      createdById: bobAcme.id,
    },
  });

  // Stark Tasks
  const task7 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject1.id,
      title: 'Calibrate repulsor capacitor discharge rates',
      description: 'Run automated diagnostics across all Mark 85 subroutines.',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.URGENT,
      dueDate: new Date(Date.now() + 86400000 * 3),
      createdById: tonyStark.id,
    },
  });

  const task8 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject1.id,
      title: 'Deploy FRIDAY AI assistant neural network patch',
      description: 'Update voice synthesis and threat assessment predictive models.',
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() - 86400000 * 2),
      createdById: tonyStark.id,
    },
  });

  const task9 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject1.id,
      title: 'Armor nanotech composite stress testing',
      description: 'Perform kinetic impact analysis up to Mach 5 velocities.',
      status: TaskStatus.REVIEW,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() + 86400000 * 6),
      createdById: tonyStark.id,
    },
  });

  const task10 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject2.id,
      title: 'Metropolitan substation power grid synchronization',
      description: 'Route clean arc reactor energy into the municipal power grid.',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.URGENT,
      dueDate: new Date(Date.now() + 86400000 * 4),
      createdById: adminStark.id,
    },
  });

  const task11 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject2.id,
      title: 'City Council compliance and environmental audit',
      description: 'Submit safety certificates and zero-emission validation reports.',
      status: TaskStatus.DONE,
      priority: TaskPriority.MEDIUM,
      dueDate: new Date(Date.now() - 86400000 * 1),
      createdById: pepperStark.id,
    },
  });

  const task12 = await prisma.task.create({
    data: {
      orgId: starkOrg.id,
      projectId: starkProject2.id,
      title: 'Install automated thermal safety circuit breakers',
      description: 'Ensure triple redundancy on secondary arc reactor coolant loops.',
      status: TaskStatus.TODO,
      priority: TaskPriority.HIGH,
      dueDate: new Date(Date.now() + 86400000 * 14),
      createdById: pepperStark.id,
    },
  });

  console.log('📋 Created 12 Tasks across all Statuses and Priorities');

  // ----------------------------------------------------
  // 6. Create Task Assignments
  // ----------------------------------------------------
  await prisma.taskAssignment.createMany({
    data: [
      { taskId: task1.id, userId: aliceAcme.id, assignedById: adminAcme.id },
      { taskId: task2.id, userId: aliceAcme.id, assignedById: adminAcme.id },
      { taskId: task2.id, userId: bobAcme.id, assignedById: adminAcme.id },
      { taskId: task3.id, userId: adminAcme.id, assignedById: adminAcme.id },
      { taskId: task4.id, userId: bobAcme.id, assignedById: adminAcme.id },
      { taskId: task5.id, userId: aliceAcme.id, assignedById: adminAcme.id },
      { taskId: task7.id, userId: tonyStark.id, assignedById: adminStark.id },
      { taskId: task8.id, userId: tonyStark.id, assignedById: adminStark.id },
      { taskId: task9.id, userId: tonyStark.id, assignedById: pepperStark.id },
      { taskId: task10.id, userId: pepperStark.id, assignedById: adminStark.id },
      { taskId: task11.id, userId: pepperStark.id, assignedById: tonyStark.id },
      { taskId: task12.id, userId: tonyStark.id, assignedById: pepperStark.id },
    ],
  });

  console.log('📌 Assigned Users to Tasks');

  // ----------------------------------------------------
  // 7. Create Comments
  // ----------------------------------------------------
  await prisma.comment.createMany({
    data: [
      {
        taskId: task1.id,
        userId: adminAcme.id,
        content: 'Figma prototypes look fantastic! Moving this forward to implementation.',
      },
      {
        taskId: task2.id,
        userId: aliceAcme.id,
        content: 'Bcrypt hashing and JWT rotation logic completed. Working on Supertest integration suite.',
      },
      {
        taskId: task2.id,
        userId: bobAcme.id,
        content: 'Make sure we include rate limiting on /auth/login and /auth/register.',
      },
      {
        taskId: task7.id,
        userId: tonyStark.id,
        content: 'Capacitor output boosted to 120%. JARVIS is logging the harmonics.',
      },
      {
        taskId: task10.id,
        userId: pepperStark.id,
        content: 'Mayor office approved the clean energy connection permits.',
      },
    ],
  });

  console.log('💬 Created initial Task Comments');
  console.log('✅ Database Seed Completed Successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

