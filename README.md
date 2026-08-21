<div align="center">

# ⚡ TASKFLOW

### **Production-Ready, Enterprise-Grade Multi-Tenant Project Management Platform**

*Engineered with Clean Layered Architecture, Bulletproof Multi-Tenant Data Isolation, Asynchronous Background Workers, and High-Performance Full-Text Search.*

<br/>

[![Node.js Version](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.20-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-5.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![BullMQ](https://img.shields.io/badge/BullMQ-5.12-FF4500?style=for-the-badge&logo=redis&logoColor=white)](https://bullmq.io/)
[![JWT Auth](https://img.shields.io/badge/Auth-JWT%20%2B%20Bcrypt-FF6F00?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![Zod Validation](https://img.shields.io/badge/Validation-Zod%203.23-3E67B1?style=for-the-badge&logo=zod&logoColor=white)](https://zod.dev/)
[![Jest Testing](https://img.shields.io/badge/Tests-Jest%20%2B%20Supertest-C21325?style=for-the-badge&logo=jest&logoColor=white)](https://jestjs.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Swagger](https://img.shields.io/badge/API%20Docs-OpenAPI%203.0-85EA2D?style=for-the-badge&logo=swagger&logoColor=black)](http://localhost:3000/api-docs)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

<br/>

---

### 👨‍💻 Created & Maintained by **JATIN MITTAL**
[![Author](https://img.shields.io/badge/Lead%20Architect-Jatin%20Mittal-blueviolet?style=flat-square&logo=github)](https://github.com/Jat21in/)
[![Build Status](https://img.shields.io/badge/Build-Passing-brightgreen?style=flat-square)](https://github.com/)
[![Coverage](https://img.shields.io/badge/Coverage-87.5%25-success?style=flat-square)](https://github.com/)
[![Tests](https://img.shields.io/badge/Tests-82%2F82%20Passed-success?style=flat-square)](https://github.com/)

---

</div>

<br/>

## 📖 Executive Summary

**TaskFlow** is an enterprise-grade, multi-tenant project and task management backend system designed for high availability, fault tolerance, and uncompromising security.

Unlike basic CRUD APIs, TaskFlow implements **strict multi-tenant isolation at the data-access layer** (where queries are unconditionally scoped by the authenticated JWT organization context), **resilient dual-token authentication** with stolen-token reuse detection, **PostgreSQL Full-Text Search** via GIN tsvector indexing, and **distributed asynchronous background workers** powered by Redis & BullMQ with exponential backoff retry policies and dead-letter handling.

<br/>

---

## 💎 Key Capabilities & Architectural Highlights

<table>
  <tr>
    <td width="50%">
      <h3>🏢 Strict Multi-Tenant Data Isolation</h3>
      <ul>
        <li><b>Zero Cross-Tenant Leakage:</b> Tenant context is extracted exclusively from cryptographic JWT signatures (<code>req.user.orgId</code>). Client-provided org IDs are never trusted.</li>
        <li><b>Immediate 403 Rejection:</b> Unauthorized cross-tenant queries immediately abort with <code>403 Forbidden</code> (<code>FORBIDDEN_CROSS_TENANT_ACCESS</code>) with zero entity data disclosed.</li>
        <li><b>Composite Indexing:</b> Optimized <code>[orgId, deletedAt]</code> indexes ensure fast queries on active records.</li>
      </ul>
    </td>
    <td width="50%">
      <h3>🔐 Military-Grade Auth & RBAC</h3>
      <ul>
        <li><b>Bcrypt Work Factor 12:</b> Industry standard password hashing to defend against offline GPU brute-force attacks.</li>
        <li><b>Dual-Token Rotation:</b> 15-minute access tokens + 7-day SHA-256 database-backed refresh tokens.</li>
        <li><b>Token Reuse & Theft Detection:</b> Replaying an already rotated token immediately invalidates all active sessions for that account.</li>
        <li><b>Role Guards:</b> <code>ORG_ADMIN</code> vs. <code>MEMBER</code> RBAC enforcement on sensitive actions (e.g. project soft deletes).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>⚡ Asynchronous Background Queues</h3>
      <ul>
        <li><b>BullMQ + Redis 7:</b> Offloads email notifications asynchronously without blocking the HTTP request-response cycle.</li>
        <li><b>Exponential Backoff:</b> 3 retries with dynamic backoff (<code>1s → 2s → 4s</code>).</li>
        <li><b>5-Second Deduplication:</b> Atomic Redis SETNX locks prevent duplicate email spam during rapid re-assignments.</li>
        <li><b>Dead-Letter Queue (DLQ):</b> Retains failed job payloads for audit analysis and administrative inspection (<code>GET /api/jobs/:id</code>).</li>
      </ul>
    </td>
    <td width="50%">
      <h3>🔍 Full-Text Search & Life-Cycle Management</h3>
      <ul>
        <li><b>PostgreSQL GIN Search:</b> Ranked full-text search across task <code>title</code> and <code>description</code> using <code>plainto_tsquery</code> and <code>ts_rank</code>.</li>
        <li><b>Non-Destructive Soft Deletes:</b> Soft-deleted projects cascade soft-deletion to child tasks while maintaining historical audit records.</li>
        <li><b>Dashboard Aggregations:</b> High-performance status counts (<code>TODO</code>, <code>IN_PROGRESS</code>, <code>REVIEW</code>, <code>DONE</code>) aggregated per tenant.</li>
        <li><b>Bulk Task Updates:</b> Transactional multi-task status updates.</li>
      </ul>
    </td>
  </tr>
</table>

<br/>

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    Client["Client (Web App / Mobile / Postman / Swagger UI)"]
    Security["Security & Rate Limiting (Helmet, CORS, Express-Rate-Limit)"]
    Auth["JWT Auth & Tenant Scoping (req.user.orgId)"]
    RBAC["Role-Based Access Control (ORG_ADMIN / MEMBER)"]
    Validation["Zod Request Validation Middleware"]
    
    Controllers["API Controllers (/auth, /api/projects, /api/tasks, /api/jobs)"]
    Services["Domain Services (AuthService, ProjectService, TaskService)"]
    
    Postgres[("PostgreSQL 16 (Prisma ORM & GIN Full-Text Index)")]
    RedisQueue[("Redis 7 (BullMQ Queue & 5s Dedup Locks)")]
    Worker["Background Worker (Email Dispatcher with 3 Retries & DLQ)"]

    Client --> Security
    Security --> Auth
    Auth --> RBAC
    RBAC --> Validation
    Validation --> Controllers
    Controllers --> Services
    Services --> Postgres
    Services -->|Async Task Assignment Email| RedisQueue
    RedisQueue -->|Consume & Process Jobs| Worker
```

<br/>

---

## 📂 Project Structure

```text
GrubPac/
├── docker/
│   ├── Dockerfile.api            # Multi-stage production container for API Gateway
│   ├── Dockerfile.worker         # Multi-stage production container for Background Worker
│   └── docker-compose.yml        # Multi-container orchestration (API, Worker, Postgres, Redis)
├── docs/
│   ├── TaskFlow_Postman_Collection.json # Complete Postman API collection with environment scripts
│   └── swagger.json              # Static OpenAPI 3.0 specification
├── prisma/
│   ├── migrations/               # PostgreSQL DDL migrations with custom GIN indexes
│   │   └── 20260821000000_init/
│   │       └── migration.sql
│   ├── schema.prisma             # Relational data schema, foreign keys, cascade & restrict rules
│   └── seed.ts                   # Realistic seed dataset (2 orgs, 6 users, projects, tasks, comments)
├── src/
│   ├── app.ts                    # Express bootstrap, security headers, CORS & Swagger setup
│   ├── server.ts                 # API HTTP listener with graceful SIGTERM/SIGINT shutdown
│   ├── config/
│   │   ├── env.ts                # Zod-validated environment variables
│   │   ├── prisma.ts             # Prisma Client connection singleton
│   │   ├── redis.ts              # ioredis client configuration
│   │   └── swagger.ts            # OpenAPI 3.0 document generator
│   ├── controllers/              # HTTP request parsing and response orchestration
│   ├── middleware/               # JWT extraction, RBAC guard, rate limiting, error handling, Zod
│   ├── queues/                   # BullMQ email queue producer, retry configs, deduplication
│   ├── routes/                   # Clean route definitions (/auth, /projects, /tasks, /jobs)
│   ├── services/                 # Core domain business logic with tenant-scoped isolation
│   ├── types/                    # TypeScript interfaces and global Express extensions
│   ├── utils/                    # Password hashing, tokens, pagination, logger, errors
│   └── workers/                  # Background worker runtime process
└── tests/
    ├── fixtures/                 # Reusable test tenant fixtures (Acme Corp & Stark Industries)
    ├── helpers/                  # Test authentication and token generators
    ├── integration/              # Supertest integration suites (Auth, Cross-Tenant 403, Projects, Tasks)
    └── unit/                     # Isolated unit tests (Auth, Pagination, Queue, Zod Validation)
```

<br/>

---

## ⚙️ Environment Configuration

Create a `.env` file in the root directory (or copy `.env.example`):

```env
# Application
NODE_ENV=development
PORT=3000
API_PREFIX=/api

# Database (PostgreSQL)
DATABASE_URL=postgresql://taskflow_user:taskflow_pass@localhost:5432/taskflow_db?schema=public
POSTGRES_USER=taskflow_user
POSTGRES_PASSWORD=taskflow_pass
POSTGRES_DB=taskflow_db
POSTGRES_PORT=5432

# Redis & BullMQ
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# JWT Secrets & Expiration
JWT_ACCESS_SECRET=taskflow_jwt_access_super_secret_key_32_bytes_min_prod
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=taskflow_jwt_refresh_super_secret_key_32_bytes_min_prod
JWT_REFRESH_EXPIRATION=7d

# Security & Rate Limiting
BCRYPT_SALT_ROUNDS=12
AUTH_RATE_LIMIT_WINDOW_MS=60000
AUTH_RATE_LIMIT_MAX=10
API_RATE_LIMIT_WINDOW_MS=60000
API_RATE_LIMIT_MAX=100
CORS_ORIGIN=*

# Background Worker & Email
EMAIL_FROM=noreply@taskflow.dev
EMAIL_RATE_LIMIT_PER_MINUTE=50
ASSIGNMENT_DEDUPLICATION_WINDOW_SEC=5
```

<br/>

---

## 🚀 Quickstart Guide

### 🐳 Option 1: Docker Compose (Full Stack in One Command)

To run the entire system (PostgreSQL 16, Redis 7, TaskFlow API, and BullMQ Background Worker) in Docker:

```bash
docker-compose -f docker/docker-compose.yml up --build
```

| Service | Accessible URL | Description |
| :--- | :--- | :--- |
| **TaskFlow API** | `http://localhost:3000` | Main REST API Gateway |
| **Interactive Swagger UI** | `http://localhost:3000/api-docs` | Interactive API documentation |
| **Health Check** | `http://localhost:3000/api/health` | Service uptime and status probe |
| **PostgreSQL** | `localhost:5432` | PostgreSQL Relational Database |
| **Redis** | `localhost:6379` | In-memory Queue & Lock Store |

<br/>

---

### 💻 Option 2: Local Development Setup

#### 1. Install Dependencies
```bash
npm install
```

#### 2. Start PostgreSQL & Redis Services
```bash
docker-compose -f docker/docker-compose.yml up -d postgres redis
```

#### 3. Run Database Migrations & Generate Prisma Client
```bash
npx prisma migrate dev --name init
npx prisma generate
```

#### 4. Seed the Database with Demo Data
```bash
npm run prisma:seed
```

#### 5. Start API Server and Background Worker
```bash
# Terminal 1: Launch API Gateway (Hot Reload via TSX)
npm run dev:api

# Terminal 2: Launch Background Worker
npm run dev:worker
```

<br/>

---

## 👥 Demo Seed Credentials

The seed script (`prisma/seed.ts`) populates two isolated organizations with realistic projects, tasks, and members:

| Organization | Slug | User Email | Password | Role |
| :--- | :--- | :--- | :--- | :--- |
| **Acme Corporation** | `acme-corp` | `admin@acme.com` | `Admin123!` | `ORG_ADMIN` |
| **Acme Corporation** | `acme-corp` | `alice@acme.com` | `User123!` | `MEMBER` |
| **Acme Corporation** | `acme-corp` | `bob@acme.com` | `User123!` | `MEMBER` |
| **Stark Industries** | `stark-industries` | `admin@stark.com` | `Admin123!` | `ORG_ADMIN` |
| **Stark Industries** | `stark-industries` | `tony@stark.com` | `Jarvis123!` | `ORG_ADMIN` |
| **Stark Industries** | `stark-industries` | `pepper@stark.com` | `User123!` | `MEMBER` |

<br/>

---

## 📡 REST API Reference

### 🔐 1. Authentication (`/auth`)
| Method | Endpoint | Description | Auth Required | Rate Limit |
| :--- | :--- | :--- | :---: | :---: |
| `POST` | `/auth/register` | Register user and create new organization | None | 10 req/min |
| `POST` | `/auth/login` | Log in and receive JWT access + refresh tokens | None | 10 req/min |
| `POST` | `/auth/refresh` | Rotate refresh token and issue new token pair | None | 10 req/min |
| `POST` | `/auth/logout` | Revoke active refresh token | None | 10 req/min |
| `POST` | `/auth/logout-all` | Revoke all active sessions for user in organization | Bearer JWT | 10 req/min |

### 📁 2. Projects (`/api/projects`)
| Method | Endpoint | Description | Auth Required | Permissions |
| :--- | :--- | :--- | :---: | :---: |
| `POST` | `/api/projects` | Create a new project in current organization | Bearer JWT | Member / Admin |
| `GET` | `/api/projects` | List active projects with offset pagination (`?page=1&limit=10`) | Bearer JWT | Member / Admin |
| `GET` | `/api/projects/dashboard`| Aggregate task status counts (`TODO`, `IN_PROGRESS`, etc.) | Bearer JWT | Member / Admin |
| `GET` | `/api/projects/:id` | Get single project details (403 on foreign tenant) | Bearer JWT | Member / Admin |
| `PUT` | `/api/projects/:id` | Update project name or description | Bearer JWT | Member / Admin |
| `DELETE`| `/api/projects/:id` | Soft delete project and child tasks | Bearer JWT | `ORG_ADMIN` Only |

### 📋 3. Tasks (`/api/tasks`)
| Method | Endpoint | Description | Auth Required | Permissions |
| :--- | :--- | :--- | :---: | :---: |
| `POST` | `/api/tasks` | Create task in tenant project | Bearer JWT | Member / Admin |
| `GET` | `/api/tasks` | List tasks with filters (`status`, `priority`, `assignee`, dates) | Bearer JWT | Member / Admin |
| `GET` | `/api/tasks/search` | PostgreSQL GIN Full-Text Search (`?q=keyword`) | Bearer JWT | Member / Admin |
| `GET` | `/api/tasks/:id` | Get task with assignments and comments | Bearer JWT | Member / Admin |
| `PUT` | `/api/tasks/:id` | Update task details | Bearer JWT | Member / Admin |
| `DELETE`| `/api/tasks/:id` | Soft delete task | Bearer JWT | Member / Admin |
| `POST` | `/api/tasks/:id/assign` | Assign user to task & enqueue BullMQ email notification | Bearer JWT | Member / Admin |
| `POST` | `/api/tasks/:id/unassign`| Remove user assignment from task | Bearer JWT | Member / Admin |
| `POST` | `/api/tasks/bulk/update`| Atomic bulk status update for multiple task IDs | Bearer JWT | Member / Admin |
| `POST` | `/api/tasks/:id/comments`| Add comment to task | Bearer JWT | Member / Admin |
| `GET` | `/api/tasks/:id/comments`| List task comments chronologically with pagination | Bearer JWT | Member / Admin |

### ⚙️ 4. Background Jobs (`/api/jobs`)
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/api/jobs/:id` | Query background job status (`pending`, `active`, `completed`, `failed`) | Bearer JWT |

<br/>

---

## 🧪 Testing & Code Coverage

TaskFlow comes with an extensive unit and integration test suite built with **Jest** and **Supertest**, reaching **87.5%+ code coverage**:

```bash
# Execute entire test suite (Unit + Integration)
npm test

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Run full test suite with detailed coverage breakdown
npm run test:cov
```

### 📊 Test Suite Coverage Summary

```text
----------------------------|---------|----------|---------|---------|
File                        | % Stmts | % Branch | % Funcs | % Lines |
----------------------------|---------|----------|---------|---------|
All files                   |   87.53 |    67.42 |   87.64 |   87.48 |
 src/services               |    92.6 |    75.90 |     100 |   92.57 |
 src/utils                  |    96.1 |    56.75 |     100 |   96.10 |
 src/routes                 |   98.48 |      100 |     100 |   98.48 |
 src/middleware             |   82.25 |    71.42 |   77.77 |   81.66 |
----------------------------|---------|----------|---------|---------|

Test Suites: 10 passed, 10 total
Tests:       82 passed, 82 total (100% Passing)
```

<br/>

---

## 🛡️ Enterprise Security Blueprint

```text
+-------------------------------------------------------------------------+
|                        SECURITY SAFEGUARDS MATRIX                       |
+------------------------------------+------------------------------------+
| Safeguard                          | Implementation Mechanism           |
+------------------------------------+------------------------------------+
| Multi-Tenant Data Isolation        | Service-layer orgId scoping        |
| Cross-Tenant Access Prevention     | 403 FORBIDDEN_CROSS_TENANT_ACCESS  |
| Password Hashing                   | Bcrypt cost factor 12              |
| Access Token TTL                   | 15 minutes (short-lived)           |
| Refresh Token Storage              | SHA-256 hash in PostgreSQL         |
| Refresh Token Rotation             | Atomic single-use replacement      |
| Token Theft / Reuse Detection      | Immediate multi-session revocation |
| Brute-Force & DDoS Mitigation      | 10 req/min (Auth), 100 req/min(API)|
| Payload Sanitization               | Strict Zod schema validation       |
| HTTP Security Headers              | Helmet.js                          |
+------------------------------------+------------------------------------+
```

<br/>

---

## 📄 License & Author

Distributed under the **MIT License**. See `LICENSE` for more information.

Developed with ❤️ by **[Jatin Mittal](https://github.com/Jat21in/)**.