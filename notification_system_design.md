# Notification System Design

---

## Stage 1

### Overview

A campus notification platform for students to receive real-time updates about **Placements**, **Events**, and **Results**.

---

### REST API Endpoints

#### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new student |
| POST | `/api/auth/login` | Login and receive JWT token |
| POST | `/api/auth/logout` | Invalidate session/token |

---

#### Notifications

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/notifications` | Get all notifications for logged-in student |
| GET | `/api/notifications/:id` | Get a single notification by ID |
| PATCH | `/api/notifications/:id/read` | Mark a notification as read |
| PATCH | `/api/notifications/read-all` | Mark all notifications as read |
| DELETE | `/api/notifications/:id` | Delete a notification |
| GET | `/api/notifications/unread-count` | Get count of unread notifications |

---

#### Admin — Send Notifications

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/admin/notifications` | Send a notification to one or all students |
| GET | `/api/admin/notifications` | List all sent notifications |

---

### Request / Response Schemas

#### `POST /api/auth/login`

**Request Headers:**
```
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "student@college.edu",
  "password": "securePassword123"
}
```

**Response (200):**
```json
{
  "success": true,
  "token": "<jwt_token>",
  "student": {
    "id": "uuid",
    "name": "Ujjawal Kaushal",
    "email": "student@college.edu"
  }
}
```

---

#### `GET /api/notifications`

**Request Headers:**
```
Authorization: Bearer <jwt_token>
```

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| `type` | string | Filter by type: `Placement`, `Event`, `Result` |
| `isRead` | boolean | Filter by read status |
| `page` | number | Pagination page (default: 1) |
| `limit` | number | Items per page (default: 20) |

**Response (200):**
```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
        "type": "Placement",
        "message": "Google is visiting campus on June 20",
        "isRead": false,
        "createdAt": "2026-04-22T17:51:30Z"
      }
    ],
    "pagination": {
      "total": 120,
      "page": 1,
      "limit": 20,
      "totalPages": 6
    }
  }
}
```

---

#### `POST /api/admin/notifications`

**Request Headers:**
```
Authorization: Bearer <admin_jwt_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "type": "Placement",
  "message": "Amazon hiring drive on June 25",
  "targetStudentIds": ["uuid1", "uuid2"],
  "sendToAll": false
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Notification sent to 2 students"
}
```

---

#### `PATCH /api/notifications/:id/read`

**Request Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response (200):**
```json
{
  "success": true,
  "message": "Notification marked as read"
}
```

---

### Real-Time Notification Mechanism

**Chosen approach: WebSockets (Socket.IO)**

When a student logs in, the server opens a persistent WebSocket connection keyed by `studentId`. When an admin sends a notification, the server emits a `notification:new` event to the relevant socket(s) instantly — no polling needed.

**Flow:**
```
Admin → POST /api/admin/notifications
     → Server saves to DB
     → Server emits socket event to target student room(s)
     → Client receives notification in real-time
```

**Socket Events:**
| Event | Direction | Payload |
|-------|-----------|---------|
| `notification:new` | Server → Client | `{ id, type, message, createdAt }` |
| `notification:read` | Client → Server | `{ notificationId }` |
| `notification:unread_count` | Server → Client | `{ count: 5 }` |

---

## Stage 2

### Recommended Database: PostgreSQL (Relational)

**Why PostgreSQL?**
- Notifications have a well-defined, stable schema → relational is a natural fit
- ACID compliance ensures no notification is lost mid-transaction
- Native support for `UUID`, `ENUM`, `JSONB`, and composite indexes
- Scales well with read replicas for heavy read workloads
- Rich indexing options (partial, composite, covering) to handle the read/unread filter pattern efficiently

---

### DB Schema

```sql
CREATE TABLE students (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(100) NOT NULL,
  email      VARCHAR(150) UNIQUE NOT NULL,
  password   VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE notification_type AS ENUM ('Placement', 'Event', 'Result');

CREATE TABLE notifications (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  type              notification_type NOT NULL,
  message           TEXT NOT NULL,
  is_read           BOOLEAN DEFAULT FALSE,
  created_at        TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_notifications_student_unread
  ON notifications (student_id, is_read, created_at DESC);
```

---

### REST API Queries (based on Stage 1 design)

**Fetch all unread notifications for a student (paginated):**
```sql
SELECT id, type, message, is_read, created_at
FROM notifications
WHERE student_id = $1
  AND is_read = FALSE
ORDER BY created_at DESC
LIMIT $2 OFFSET $3;
```

**Mark a notification as read:**
```sql
UPDATE notifications
SET is_read = TRUE
WHERE id = $1
  AND student_id = $2;
```

**Get unread count:**
```sql
SELECT COUNT(*) FROM notifications
WHERE student_id = $1 AND is_read = FALSE;
```

**Send notification to all students (bulk insert):**
```sql
INSERT INTO notifications (student_id, type, message)
SELECT id, $1, $2 FROM students;
```

---

### Scaling Problems at High Data Volume

| Problem | Cause | Solution |
|---------|-------|----------|
| Slow reads | Full table scans on 5M+ rows | Composite + partial indexes |
| Slow bulk inserts (notify all) | Inserting 50,000 rows synchronously | Async batch insert via message queue |
| DB overload on page load | Every page load hits DB | Redis cache for unread count + recent notifications |
| Storage bloat | Old read notifications accumulate | Archive/delete notifications older than 90 days |
| Single point of failure | One DB instance | Read replicas + connection pooling (PgBouncer) |

---

## Stage 3

### Is the original query accurate?

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

**Yes, the query is logically correct** — it fetches all unread notifications for a student sorted newest-first.

---

### Why is it slow?

1. **`SELECT *`** — fetches all columns including large `message` TEXT fields unnecessarily
2. **No index on `(studentID, isRead, createdAt)`** — causes a full sequential scan across 5,000,000 rows
3. **No `LIMIT`** — returns all unread rows; a student could have thousands
4. **`ORDER BY createdAt DESC`** without an index forces an in-memory sort of the filtered rows

**Estimated cost without index:** O(N) full table scan → very slow at 5M rows.

---

### Fix: Add a Composite Index

```sql
CREATE INDEX idx_notifications_student_unread
  ON notifications (student_id, is_read, created_at DESC);
```

**Improved query:**
```sql
SELECT id, type, message, created_at
FROM notifications
WHERE student_id = 1042
  AND is_read = FALSE
ORDER BY created_at DESC
LIMIT 20;
```

This uses the index for filter + sort in one pass — O(log N) index seek, then reads only the top 20 rows. Dramatically faster.

---

### Should we add indexes on every column?

**No.** The colleague's advice is NOT effective. Reasons:

- Every index **slows down `INSERT`, `UPDATE`, `DELETE`** because the index must also be updated
- Indexes consume disk space and memory (buffer pool)
- The query planner may choose a wrong index if too many exist
- Unused indexes add maintenance overhead with zero read benefit

**Rule:** Index only the columns that appear in `WHERE`, `ORDER BY`, or `JOIN` clauses of your most frequent queries.

---

### Query: Students who received a Placement notification in the last 7 days

```sql
SELECT DISTINCT s.id, s.name, s.email
FROM students s
JOIN notifications n ON n.student_id = s.id
WHERE n.notification_type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days';
```

---

## Stage 4

### Problem

Notifications are fetched from the database on **every page load** for every student. At 50,000 students, this creates:
- 50,000 DB queries per refresh cycle
- High read latency under concurrent load
- DB CPU/IO saturation

---

### Recommended Solution: Redis Caching

**Strategy: Cache-Aside (Lazy Loading)**

```
Request comes in
  → Check Redis for notifications:student:<id>
    → Cache HIT  → Return cached data (< 1ms)
    → Cache MISS → Query DB → Store result in Redis (TTL: 60s) → Return data
```

**What to cache:**
| Key | Value | TTL |
|-----|-------|-----|
| `notifications:student:<id>` | Last 20 notifications (JSON) | 60 seconds |
| `notifications:unread_count:<id>` | Integer count | 30 seconds |

**Cache Invalidation:**
- When a student reads a notification → delete `notifications:student:<id>` and `notifications:unread_count:<id>` from Redis
- When a new notification is pushed → delete student's cache keys (or use pub/sub to update in place)

---

### Tradeoffs

| Strategy | Pro | Con |
|----------|-----|-----|
| **Redis cache** | Extremely fast reads, offloads DB | Stale data window (up to TTL), extra infra |
| **DB read replica** | Always fresh data, no stale risk | Still hits DB, complex failover |
| **Pagination only** | Simple, no extra infra | Doesn't reduce per-user query cost |
| **CDN/Edge cache** | Good for static content | Not suitable for per-user dynamic data |

**Recommended:** Redis cache + pagination + a read replica for overflow. This covers the 80% case (reads) efficiently while keeping write consistency.

---

## Stage 5

### Problems with the original `notify_all` implementation

```
function notify_all(student_ids: array, message: string):
    for student_id in student_ids:
        send_email(student_id, message)
        save_to_db(student_id, message)
        push_to_app(student_id, message)
```

**Shortcomings:**

1. **Sequential loop** — processes 50,000 students one-by-one; extremely slow (minutes)
2. **Tight coupling** — email failure stops DB insert and push for that student
3. **No retry logic** — if `send_email` fails for 200 students, those are silently lost
4. **Blocking** — the HTTP request that triggered this hangs until all 50,000 are processed
5. **All-or-nothing** — partial failures have no recovery path
6. **Email and DB in same transaction** — they have different failure modes and should not be coupled

---

### Should DB save and email happen together?

**No.** They should be decoupled:
- DB insert is fast and reliable → do it first, synchronously
- Email is slow, rate-limited, and can fail → do it asynchronously via a queue

If email fails, the notification is still safely in the DB. The email can be retried independently.

---

### Redesigned Solution: Message Queue + Worker Pool

**Architecture:**
```
Admin triggers notify_all
  → API handler: bulk INSERT all notifications into DB (fast, atomic)
  → Enqueue one job per student into Redis Queue (BullMQ / RabbitMQ)
  → Return 202 Accepted immediately to admin

Workers (N parallel consumers):
  → Dequeue job: { student_id, message }
  → send_email()   — with retry (max 3 attempts, exponential backoff)
  → push_to_app()  — WebSocket emit
  → Mark job complete
  → Log result
```

**Revised Pseudocode:**

```
async function notify_all(student_ids: array, message: string, type: string):

    bulk_insert_notifications(student_ids, message, type)

    for student_id in student_ids:
        enqueue_job("notification_worker", {
            student_id: student_id,
            message: message,
            type: type,
            retries: 3
        })

    return { status: "accepted", queued: len(student_ids) }


async function notification_worker(job):
    try:
        await send_email(job.student_id, job.message)
        await push_to_app(job.student_id, job.message)
        log("success", job.student_id)
    except EmailFailure as e:
        log("email_failed", job.student_id, e)
        if job.retries > 0:
            requeue_job(job, delay=exponential_backoff(job.attempt))
```

---

### When `send_email` fails for 200 students mid-run

1. Failed jobs remain in the **Dead Letter Queue (DLQ)** — not lost
2. Admin is alerted via monitoring (e.g., Sentry, Datadog)
3. Worker retries up to 3 times with exponential backoff
4. Permanently failed jobs can be replayed from DLQ after the email provider recovers

---

## Stage 6

### Priority Inbox — Approach

Notifications are ranked using a **weighted scoring system** that combines:
- **Type weight**: Placement (3) > Result (2) > Event (1)
- **Recency score**: Newer notifications score higher (exponential time decay)

**Formula:**
```
score = type_weight * recency_factor
recency_factor = e^(-λ * hours_since_created)   where λ = 0.05
```

This ensures a fresh Event can still beat a week-old Placement in the ranking.

**Implementation:** See `notification_app_be/priority_inbox.js`

The top `n` notifications are selected by sorting the full list by `score DESC` and slicing the first `n` entries. Since new notifications keep arriving, the function always fetches fresh data from the API and re-ranks — no stale state.

The code is structured to run as a standalone Node.js script that:
1. Authenticates with the evaluation service
2. Fetches all notifications
3. Computes priority scores
4. Returns the top `n` ranked results

See the implementation and screenshot of output in the `notification_app_be/` directory.
