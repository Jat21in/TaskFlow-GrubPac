# TaskFlow Architecture & System Design Document

**Document Version:** 1.0.0  
**Author:** Jatin Mittal  
**System Name:** TaskFlow Backend System  
**Status:** Production Ready  

---

## 1. Executive Summary & Strategic Objectives

**TaskFlow** is an enterprise-grade, multi-tenant project management backend platform engineered in **TypeScript** and **Node.js** running on **PostgreSQL (Prisma ORM)**, **Redis**, and **BullMQ**. 

The core mission of the architecture is to deliver:
1. **Bulletproof Multi-Tenant Data Isolation**: Absolute prevention of cross-tenant data leakage by enforcing organization-scoped queries directly at the service layer derived exclusively from cryptographically verified JWT tokens.
2. **Zero-Trust Authentication & RBAC**: Dual-token architecture with single-use refresh token rotation, stolen-token replay detection, bcrypt cost factor 12, and strict role permissions (`ORG_ADMIN`, `MEMBER`).
3. **Decoupled Asynchronous Processing**: Offloading resource-intensive notifications to background BullMQ workers with exponential backoff retries, Redis-based deduplication, and dead-letter queue (DLQ) recovery.
4. **Predictable Query Performance**: Leveraging PostgreSQL GIN Full-Text Search indexes, multi-column composite indexes, and non-destructive soft deletes.

---

## 2. High-Level System Architecture

TaskFlow adopts a **Clean Layered Architecture** with unidirectional dependency flow.

```mermaid
flowchart TD
    Client["Client Layer (SPA / Mobile / Swagger UI / Postman)"]
    
    Security["Gateway & Security (Helmet, CORS, Rate Limiters)"]
    AuthMiddleware["JWT Authentication & Tenant Extraction (req.user)"]
    RBACMiddleware["RBAC Role Authorization (ORG_ADMIN / MEMBER)"]
    ValidateMiddleware["Zod Input Validation Middleware"]
    
    Controllers["Controller Layer (/auth, /projects, /tasks, /jobs)"]
    Services["Service & Business Logic Tier (Auth, Project, Task, Email)"]
    
    PrismaClient["Data Access Layer (Prisma ORM Client)"]
    RedisClient["Redis Cache & Lock Client (ioredis)"]
    QueueProducer["BullMQ Queue Producer (email-notifications)"]
    
    PostgresDB[("PostgreSQL 16 Database (GIN FTS & Foreign Keys)")]
    RedisStore[("Redis 7 Store (Queue Storage & Dedup Locks)")]
    
    BullMQWorker["BullMQ Background Worker Process"]
    EmailDispatcher["Email Notification Service (Retries & DLQ)"]

    Client --> Security
    Security --> AuthMiddleware
    AuthMiddleware --> RBACMiddleware
    RBACMiddleware --> ValidateMiddleware
    ValidateMiddleware --> Controllers
    
    Controllers --> Services
    
    Services --> PrismaClient --> PostgresDB
    Services --> RedisClient --> RedisStore
    Services --> QueueProducer --> RedisStore
    
    RedisStore -->|Consume Jobs| BullMQWorker --> EmailDispatcher
```

---

## 3. Component Layer Breakdown

```text
+----------------------------------------------------------------------------------------------------+
|                                    TASKFLOW LAYERED ARCHITECTURE                                   |
+----------------------------------------------------------------------------------------------------+
|  1. PRESENTATION & SECURITY LAYER                                                                  |
|     • Helmet.js Security Headers | CORS Origin Policy | IP Rate Limiters                           |
|     • JWT Bearer Token Verification & User Context Attachment (req.user = { userId, orgId, ... })  |
|     • RBAC Middleware | Zod Request Body, Query, and Param Validation                              |
+----------------------------------------------------------------------------------------------------+
|  2. CONTROLLER LAYER                                                                               |
|     • AuthController | ProjectController | TaskController | JobController                          |
|     • Parses sanitized HTTP inputs, delegates to domain services, formats standardized envelopes   |
+----------------------------------------------------------------------------------------------------+
|  3. DOMAIN SERVICE LAYER (BUSINESS LOGIC)                                                          |
|     • AuthService: Registration, password hashing, token rotation, theft detection, revocation     |
|     • ProjectService: Tenant-scoped CRUD, soft deletion, status dashboard aggregations             |
|     • TaskService: Tenant-scoped task CRUD, GIN full-text search, assignments, comments            |
|     • EmailService: Email rendering, rate limiting (50/min), mock delivery                         |
+----------------------------------------------------------------------------------------------------+
|  4. DATA & ASYNCHRONOUS WORKER LAYER                                                               |
|     • Prisma ORM: PostgreSQL type-safe queries, composite indexes, soft delete filters             |
|     • BullMQ Queue & Worker: Asynchronous task assignment emails, 1s->2s->4s retries, DLQ         |
|     • Redis 7: Distributed atomic SETNX lock for 5-second assignment deduplication                 |
+----------------------------------------------------------------------------------------------------+
```

---

## 4. Multi-Tenant Isolation & Security Model

### 4.1 Multi-Tenant Tenancy Model
TaskFlow implements a **Shared Database, Shared Schema** architecture with logical row-level tenant discrimination via `org_id`:
- Every organization represents an isolated tenant.
- Users belong to organizations via the `org_members` join table.
- All tenant resources (`projects`, `tasks`, `refresh_tokens`) hold a non-nullable foreign key `org_id` referencing `organizations(id)`.

### 4.2 Cryptographic Tenant Scoping
Tenant identity is **never accepted from client request bodies or query parameters**. 
1. Upon successful authentication, the server signs a JWT access token embedding:
   ```json
   {
     "userId": "uuid-user-id",
     "orgId": "uuid-org-id",
     "role": "ORG_ADMIN",
     "email": "user@example.com"
   }
   ```
2. The `authenticateJWT` middleware verifies the token signature and injects `req.user` into the Express Request lifecycle.
3. Every downstream query in `ProjectService` and `TaskService` mandates:
   ```typescript
   where: {
     orgId: req.user.orgId,
     deletedAt: null
   }
   ```

### 4.3 Cross-Tenant 403 Enforcement Strategy
When an entity is requested by primary key (`id`):
1. The service looks up the entity.
2. If the entity exists but its `orgId` does not match `req.user.orgId`, the system raises a `CrossTenantForbiddenError`.
3. The global error handler converts this into:
   ```json
   {
     "error": "Forbidden: Cross-tenant access is strictly prohibited",
     "code": "FORBIDDEN_CROSS_TENANT_ACCESS"
   }
   ```
   *HTTP Status Code: 403 Forbidden (No entity details or existence metadata leaked).*

---

## 5. Authentication & Session Security Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Gateway as API Gateway / Auth
    participant DB as PostgreSQL
    participant Redis as Redis (Rate Limit)

    Note over User,Gateway: 1. Login / Registration
    User->>Gateway: POST /auth/login { email, password }
    Gateway->>Redis: Check IP Rate Limit (max 10/min)
    Gateway->>DB: Query User & Org Membership
    Gateway->>Gateway: Verify Bcrypt Hash (Cost 12)
    Gateway->>Gateway: Generate 15-min Access JWT & 40-byte Random Refresh Token
    Gateway->>DB: Store SHA-256(RefreshToken) with 7-day TTL
    Gateway-->>User: Return { accessToken, refreshToken }

    Note over User,Gateway: 2. Authenticated API Calls
    User->>Gateway: GET /api/projects [Authorization: Bearer <accessToken>]
    Gateway->>Gateway: Verify JWT Signature & Extract { userId, orgId, role }
    Gateway->>DB: Query Projects WHERE orgId = req.user.orgId
    Gateway-->>User: Return 200 OK + Paginated Projects

    Note over User,Gateway: 3. Token Rotation (/auth/refresh)
    User->>Gateway: POST /auth/refresh { refreshToken }
    Gateway->>DB: Lookup SHA-256(refreshToken)
    alt Token already revoked (Theft Detection)
        Gateway->>DB: Revoke ALL active refresh tokens for user & org
        Gateway-->>User: 401 Unauthorized (Session Invalidated)
    else Token valid & active
        Gateway->>DB: Atomic Transaction: Revoke Old Token & Insert Rotated Token
        Gateway-->>User: Return new { accessToken, refreshToken }
    end
```

### 5.1 Security Specifications Matrix

| Security Control | Implementation Mechanism | Technical Rationale |
| :--- | :--- | :--- |
| **Password Hashing** | `bcrypt` (work factor 12) | Defends against GPU rainbow table and brute-force attacks |
| **Access Token TTL** | JWT (15 minutes) | Minimizes exposure window in case of token interception |
| **Refresh Token Storage** | SHA-256 Hash in PostgreSQL | Stolen database dumps cannot expose raw usable refresh tokens |
| **Theft Detection** | `revoked_at` & `replaced_by_token` lineage | Immediate revocation of all user sessions upon replaying old tokens |
| **Rate Limiting** | `express-rate-limit` | 10 req/min for Auth endpoints; 100 req/min for General APIs |
| **Input Sanitization** | `Zod` schemas | Strict schema parsing prevents prototype pollution and invalid formats |
| **HTTP Headers** | `Helmet.js` | Disables `X-Powered-By`, enables HSTS, X-Frame-Options, X-XSS-Protection |

---

## 6. Database Architecture & Relational Modeling

### 6.1 Entity-Relationship Diagram

```text
  +------------------+         +------------------+         +------------------+
  |  organizations   |         |      users       |         |   org_members    |
  +------------------+         +------------------+         +------------------+
  | id (PK)          |<---+    | id (PK)          |<---+    | id (PK)          |
  | name             |    |    | email (UQ)       |    |    | org_id (FK)      |---+
  | slug (UQ)        |    |    | password_hash    |    +--->| user_id (FK)     |   |
  | created_at       |    |    | name             |         | role (ENUM)      |   |
  | updated_at       |    |    | created_at       |         +------------------+   |
  +------------------+    |    +------------------+                   |            |
           |              |             |                             |            |
           |              |             |                             |            |
           v              |             v                             |            |
  +------------------+    |    +------------------+                   |            |
  |     projects     |    |    |  refresh_tokens  |                   |            |
  +------------------+    |    +------------------+                   |            |
  | id (PK)          |    +--->| org_id (FK)      |                   |            |
  | org_id (FK)      |----+    | user_id (FK)     |                   |            |
  | name             |         | token_hash (UQ)  |                   |            |
  | description      |         | expires_at       |                   |            |
  | created_by_id(FK)|         | revoked_at       |                   |            |
  | deleted_at       |         +------------------+                   |            |
  +------------------+                                                |            |
           |                                                          |            |
           v                                                          |            |
  +------------------+         +------------------+         +---------v--------+
  |      tasks       |         |     comments     |         | task_assignments |
  +------------------+         +------------------+         +------------------+
  | id (PK)          |<------->| id (PK)          |         | id (PK)          |
  | org_id (FK)      |         | task_id (FK)     |<------->| task_id (FK)     |
  | project_id (FK)  |         | user_id (FK)     |         | user_id (FK)     |
  | title            |         | content          |         | assigned_by (FK) |
  | description      |         | created_at       |         | assigned_at      |
  | status (ENUM)    |         +------------------+         +------------------+
  | priority (ENUM)  |
  | due_date         |
  | deleted_at       |
  +------------------+
```

### 6.2 Cascade vs. Restrict Referential Policies
- **Organization Deletion**: `ON DELETE CASCADE` across `org_members`, `projects`, `tasks`, `refresh_tokens` ensuring clean tenant decommissioning without orphan records.
- **Project Deletion**: `ON DELETE CASCADE` to child `tasks`, `task_assignments`, and `comments`.
- **User Integrity**: `ON DELETE RESTRICT` on project and task creators (`created_by_id`) to preserve audit and provenance history.
- **Assignment Tracking**: `ON DELETE SET NULL` on `assigned_by_id` when assigner account is removed.

### 6.3 Strategic Indexing Rationale
1. `@@index([org_id, deleted_at])` on `projects` and `tasks`: Accelerates active tenant-scoped queries by skipping soft-deleted rows.
2. `@@index([project_id, status, deleted_at])` on `tasks`: Eliminates full-table scans during dashboard task count aggregations.
3. `@@index([org_id, status, priority, deleted_at])` on `tasks`: Satisfies multi-column filtered task listings.
4. `GIN (to_tsvector('english', ...))` on `tasks`: High-performance PostgreSQL Full-Text Search across task titles and descriptions.

---

## 7. Background Processing & Distributed Queue Architecture

```mermaid
sequenceDiagram
    autonumber
    participant Controller as TaskController
    participant TaskSvc as TaskService
    participant Postgres as PostgreSQL DB
    participant Redis as Redis 7
    participant Worker as BullMQ Worker
    participant EmailSvc as EmailService

    Controller->>TaskSvc: assignUser(orgId, taskId, targetUserId)
    TaskSvc->>Postgres: INSERT into task_assignments (taskId, userId)
    Postgres-->>TaskSvc: Assignment Persisted
    
    TaskSvc->>Redis: SET dedup:assignment:taskId:userId 1 EX 5 NX
    alt Deduplication Key Acquired (New Assignment)
        TaskSvc->>Redis: emailQueue.add('send-assignment-email', payload, { attempts: 3, backoff: 1000 })
        Redis-->>TaskSvc: Enqueued Job ID
    else Deduplicated within 5 seconds
        TaskSvc-->>Controller: Assignment Saved (Notification Skipped / Deduped)
    end

    Controller-->>Controller: Return 200 OK to Client

    Note over Redis,Worker: Asynchronous Processing Loop
    Worker->>Redis: Fetch next job from 'email-notifications'
    Worker->>EmailSvc: sendAssignmentEmail(data)
    alt Delivery Successful
        EmailSvc-->>Worker: { delivered: true }
        Worker->>Redis: Mark Job COMPLETED
    else Delivery Fails (e.g. transient network)
        Worker->>Redis: Retry after 1s (Attempt 1), 2s (Attempt 2), 4s (Attempt 3)
    else Exceeded 3 Attempts
        Worker->>Redis: Move to FAILED / Dead-Letter Queue (DLQ)
    end
```

### 7.1 Key Resiliency Features
- **Strict Execution Order**: Database assignment is committed to PostgreSQL **before** enqueuing the background job.
- **5-Second Deduplication Window**: Prevents duplicate email dispatches if an admin re-assigns the same task rapidly.
- **Exponential Backoff**: Configured with `type: 'exponential', delay: 1000` (`1s → 2s → 4s`).
- **DLQ Retention**: Retains up to 5,000 failed job records for post-mortem diagnostics via `GET /api/jobs/:id`.

---

## 8. Standardized API Protocol & Error Envelope

### 8.1 Standard Success Envelope
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional contextual message",
  "pagination": {
    "total": 45,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
}
```

### 8.2 Standard Error Envelope
```json
{
  "error": "Forbidden: Cross-tenant access is strictly prohibited",
  "code": "FORBIDDEN_CROSS_TENANT_ACCESS",
  "details": null
}
```

### 8.3 Error Codes Mapping

| HTTP Code | Error Code | Description |
| :---: | :--- | :--- |
| `400` | `BAD_REQUEST` | Malformed parameters or business constraint failure |
| `401` | `UNAUTHORIZED` | Missing, expired, or invalid JWT access/refresh token |
| `403` | `FORBIDDEN` | Insufficient role permissions (`ORG_ADMIN` required) |
| `403` | `FORBIDDEN_CROSS_TENANT_ACCESS` | Unauthorized attempt to access another organization's data |
| `404` | `NOT_FOUND` | Resource does not exist or has been soft-deleted |
| `409` | `CONFLICT` | Unique constraint violation (email or organization slug) |
| `422` | `VALIDATION_ERROR` | Request failed Zod schema validation (with field details) |
| `429` | `TOO_MANY_REQUESTS` | Rate limit threshold exceeded |
| `500` | `INTERNAL_SERVER_ERROR` | Unhandled runtime exception |

---

## 9. Infrastructure & Container Topology

```text
+-------------------------------------------------------------------------+
|                    DOCKER COMPOSE INFRASTRUCTURE TOPOLOGY               |
+-------------------------------------------------------------------------+
|                                                                         |
|  [ HOST PORT 3000 ]                                                     |
|         │                                                               |
|         ▼                                                               |
|  +────────────────────────────────+    +─────────────────────────────+  |
|  | Container: taskflow-api        |    | Container: taskflow-worker  |  |
|  | • Multi-Stage Alpine Node 20   |    | • Multi-Stage Alpine Node 20|  |
|  | • Express HTTP Server          |    | • Standalone BullMQ Worker  |  |
|  | • Swagger UI at /api-docs      |    | • Concurrency: 5            |  |
|  +────────────────────────────────+    +─────────────────────────────+  |
|         │                  │                  │                         |
|         │                  └──────────┐       │                         |
|         ▼                             ▼       ▼                         |
|  +────────────────────────────+    +─────────────────────────────────+  |
|  | Container: taskflow-postgres|    | Container: taskflow-redis       |  |
|  | • Image: postgres:16-alpine |    | • Image: redis:7-alpine         |  |
|  | • Port: 5432 (Internal/Host)|    | • Port: 6379 (Internal/Host)    |  |
|  | • Volume: postgres_data     |    | • Volume: redis_data            |  |
|  | • Healthcheck: pg_isready   |    | • Healthcheck: redis-cli ping   |  |
|  +────────────────────────────+    +─────────────────────────────────+  |
|                                                                         |
+-------------------------------------------------------------------------+
```

---

## 10. Verification & Test Metrics

The system underwent rigorous automated verification across 10 test suites:

- **Total Automated Tests:** 82 Tests (82 Passing, 0 Failing)
- **Statement Coverage:** `87.53%`
- **Line Coverage:** `87.48%`
- **Function Coverage:** `87.64%`
- **TypeScript Static Verification:** 0 compilation errors (`npx tsc --noEmit`)

---

## 11. Author & Maintainer

- **Architect & Developer:** Jatin Mittal
- **Project Name:** TaskFlow Backend System
- **License:** MIT License

