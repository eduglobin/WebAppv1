# EduGlobin — High-Level Design (HLD): Real-Time Seat Booking, Session Monitoring, Fair Allocation & Visitor Management

**Document Version:** 2.0  
**Status:** Approved Architecture Blueprint  
**Authors:** EduGlobin Core Engineering Team  
**System Target:** React 19 + Vite Frontend / Spring Boot 3.4 REST & STOMP WebSockets / Redis 7 Atomic Locks / PostgreSQL 15 + PostGIS Spatial Engine  

---

## 1. Executive Summary & Core Objectives

EduGlobin is a high-concurrency, multi-tenant Study Space, Digital Library, and Physical Circulation ERP Platform. This High-Level Design (HLD) specifies the architectural enhancements, data structures, state machines, background schedulers, and REST/WebSocket interfaces required to support:

1. **Map-Based Library Discovery**: Geospatial search with interactive map pins and live availability metrics.
2. **Visual Seat Matrix & Layout Blueprint**: Dynamic multi-status grid (`AVAILABLE`, `LOCKED`, `BOOKED`, `IN_USE`, `TEMPORARY_OUT`, `MAINTENANCE`).
3. **Dual Booking Engine**:
   - **Fixed Time Shift Booking**: Preset shift blocks (Morning, Afternoon, Evening, Night) with a mandatory 30-minute advance pre-booking window.
   - **Custom Time Flexible Slot Booking**: Student-chosen flexible durations (30m to 4h) with interval overlap checks and turnover buffers.
4. **Fair Allocation Engine**: Institute-wide single active seat rule, FIFO seat queue with 2-minute claim windows, and queue-gated top-up blocks.
5. **Check-In & Check-Out (Self-Vacate)**: Cryptographic QR / 8-character passcode gate verification and unilateral student self-vacate.
6. **7-Minute Atomic Seat Freeze**: Distributed Redis lock with 7-minute TTL preventing double-booking; auto-releases upon timer expiry if unconfirmed.
7. **Real-Time Session Monitoring**: Real-time tracking of active study duration (`time_spent_minutes`), percentage of session consumed, and live STOMP WebSocket push updates.
8. **Hour-Based Away Warnings**: Automated alert dispatched to students who remain away from their desk for prolonged durations (e.g. > 30–45 mins).
9. **Temporary Out with Reason**: Student-initiated away status capturing specific reasons (Lunch/Break, Washroom, Call, Urgent Work) with live away timers visible to desk owners.
10. **Student Self-Service Suite**: Interactive seat map, instant booking confirmation with dynamic QR passes, and a session reduction tool ("Wants to reduce time") to vacate early and release unused slots to waiting students.
11. **Admin / Library Owner Command Center**: Historical attendance/booking audit logs, on-spot walk-in POS booking, automated 15-minute ending-soon notifications, counter cancellations, and 1-click force removal for excessively absent students.
12. **Purpose-Driven Visitor Ecosystem**: Fast-track non-desk visitor passes for:
    - **Book Issue / Return**: Strict 30-minute operational window with automatic overtime alerts.
    - **Meeting / Discussion Room**: Fixed-duration collaboration room passes.
    - **Study Pass**: Single-day or multi-hour walk-in trial passes.

---

## 2. System Architecture

```mermaid
graph TD
    subgraph Clients ["Client Applications"]
        StudentWeb["Student Web App (Vite + React 19)"]
        OwnerWeb["Library Owner Portal (Port 5173 /owner)"]
        AdminWeb["Super Admin Console (Port 5174)"]
    end

    subgraph GatewayAuth ["Authentication & Edge Layer"]
        SupabaseAuth["Supabase Auth (JWT HS256 / JWKS)"]
        EdgeCaddy["Caddy Reverse Proxy & TLS Terminator"]
    end

    subgraph BackendApp ["Spring Boot 3.4 Application Server"]
        RestControllers["REST Controllers (Booking, Owner, Circulation, CRM)"]
        WebSocketEngine["STOMP WebSocket Server (/topic/library/{id}/seats)"]
        SchedulerJobs["Background Scheduled Jobs (15-min Sweeper, Away Sweeper, Queue Engine)"]
        LockManager["ResourceLockService (Atomic Redis Locks)"]
    end

    subgraph DataStore ["State & Persistence Tier"]
        RedisLockStore["Redis 7 (7-Min TTL Atomic Lock Keys)"]
        PostgresDB["PostgreSQL 15 + PostGIS (Spatial Indices & Flyway Migrations)"]
    end

    StudentWeb -->|HTTPS REST & WSS| EdgeCaddy
    OwnerWeb -->|HTTPS REST & WSS| EdgeCaddy
    AdminWeb -->|HTTPS REST| EdgeCaddy

    EdgeCaddy --> RestControllers
    EdgeCaddy --> WebSocketEngine
    RestControllers -->|Verify JWT| SupabaseAuth

    RestControllers --> LockManager
    LockManager -->|SETNX with 420s TTL| RedisLockStore
    RestControllers --> PostgresDB
    SchedulerJobs --> PostgresDB
    SchedulerJobs --> WebSocketEngine
    SchedulerJobs -->|Push Alerts| StudentWeb
```

---

## 3. Requirement-by-Requirement Functional Architecture

| # | Requirement | Implementation Strategy | Architectural Component |
| :--- | :--- | :--- | :--- |
| **1** | **Map Lib** | PostGIS spatial queries (`ST_DistanceSphere`) ranking libraries by user coordinates; Leaflet/Google Maps visual pins showing distance, price, and current occupancy. | `LocationController`, `LibraryScoringService`, `SpatialSearchService` |
| **2** | **Seats Matrix** | Interactive 2D grid matrix (`row_idx`, `col_idx`) displaying live status pins (`AVAILABLE`, `LOCKED`, `BOOKED`, `IN_USE`, `TEMPORARY_OUT`, `MAINTENANCE`) and seat tier tags (AC, Power, Girls Only). | `SeatGrid.tsx`, `seat_desks` table, `SeatStatusBroadcaster` |
| **3** | **Dual Booking Modes** | **Fixed Shifts**: Pre-booked slots with 30-min advance rule (`NOW() <= shift.start_time - 30 mins`).<br>**Custom Time**: Flexible slots (30m–4h) validated by `FlexibleSlotAvailabilityService` with turnover buffers. | `BookingService`, `FlexibleSlotAvailabilityService` |
| **4** | **Fair Allocation** | Single active seat rule per student across the institute; FIFO seat queue (`seat_queue_entries`) with 2-minute claim windows; same-seat top-up blocked when queue > 0. | `SingleActiveSeatRuleService`, `SeatQueueService`, `SessionTopupService` |
| **5** | **Check-in & Check-out** | QR scan or 8-character passcode check-in transitioning `BOOKED` -> `IN_USE`; Unilateral student self-vacate endpoint instantly returning seat to `AVAILABLE`. | `LockerService`, `BookingController (/vacate-self)`, `audit_logs` |
| **6** | **7-Min Seat Freeze** | Redis atomic key (`LOCK:SEAT:{seatId}`) set via `SETNX` with 420s (7 min) TTL. If checkout succeeds -> `BOOKED`. If TTL expires -> key evicts and seat reverts to `AVAILABLE`. | `ResourceLockService`, `SeatStatusBroadcaster` |
| **7** | **Real-Time Monitoring** | Active session stopwatch calculating `time_spent_minutes = EXTRACT(EPOCH FROM (NOW() - checked_in_at))/60`; live progress gauge displayed on student and desk portals. | `StudentDashboardPage.tsx`, `OwnerPortalPage.tsx` |
| **8** | **Hour-Based Away Warning** | Scheduled sweep checking students in `TEMPORARY_OUT` status > 30–45 mins; pushes high-priority warning notification to student phone/app before auto-vacate. | `SessionMonitoringJob` (`detectExcessiveAwayStudents`) |
| **9** | **Temporary Out with Reason** | Student endpoint setting `is_temporarily_out = TRUE`, `stepped_out_at = NOW()`, `stepped_out_reason = ?`. Desk grid displays amber badge with reason and live away stopwatch. | `BookingController (/temporary-out, /return-back)` |
| **10** | **Student Features** | Real-time seat map; instant confirmation pass with QR payload; session duration reduction ("Reduce Time") allowing students to release remaining time early. | `StudentDashboardPage.tsx`, `BookingService (/reduce-time)` |
| **11** | **Admin / Owner Controls** | Full historical attendance and visitor ledgers; On-spot walk-in POS booking (Cash/UPI); 15-minute advance ending reminder; 1-click force vacate for excessive away time. | `OwnerPortalPage.tsx`, `SessionMonitoringJob`, `OverstayService` |
| **12** | **Visitors** | Dedicated passes categorized into **Book Issue** (strict 30-minute window with overtime alerts), **Meeting** (discussion rooms), and **Study** (trial passes). | `PrivateLibraryManagementController`, `visitor_temp_passes` |

---

## 4. Entity-Relationship Data Model & Schema Catalog

```mermaid
erDiagram
    LIBRARIES ||--o{ SEAT_DESKS : contains
    LIBRARIES ||--o{ SHIFTS : configures
    LIBRARIES ||--o{ BOOKINGS : hosts
    LIBRARIES ||--o{ VISITOR_TEMP_PASSES : issues
    PROFILES ||--o{ BOOKINGS : reserves
    SEAT_DESKS ||--o{ BOOKINGS : allocated_to
    BOOKINGS ||--o{ AUDIT_LOGS : records

    BOOKINGS {
        uuid id PK
        string booking_reference UK
        uuid student_id FK
        uuid library_id FK
        uuid seat_id FK
        timestamp valid_from
        timestamp valid_until
        string status "LOCKED | BOOKED | IN_USE | COMPLETED | CANCELLED"
        timestamp checked_in_at
        boolean is_temporarily_out "NEW"
        timestamp stepped_out_at "NEW"
        string stepped_out_reason "NEW"
        int max_away_minutes "NEW (default 45)"
        timestamp away_warning_notified_at "NEW"
        int reduced_by_minutes "NEW (default 0)"
        timestamp original_valid_until "NEW"
        timestamp time_reduced_at "NEW"
        timestamp ending_soon_notified_at "NEW"
        timestamp overstay_notified_at
        timestamp actual_vacated_at
        string vacated_via
    }

    SEAT_DESKS {
        uuid id PK
        uuid library_id FK
        string seat_code
        int row_idx
        int col_idx
        string current_status "AVAILABLE | LOCKED | BOOKED | IN_USE | TEMPORARY_OUT | MAINTENANCE"
        boolean is_girls_only
        boolean has_power_socket
    }

    VISITOR_TEMP_PASSES {
        uuid id PK
        uuid library_id FK
        string name
        string phone_number
        string purpose "BOOK_ISSUE | MEETING | STUDY (NEW)"
        int window_minutes "NEW (default 30 for BOOK_ISSUE)"
        timestamp valid_from
        timestamp valid_until
        boolean is_checked_in "NEW"
        timestamp checked_in_at "NEW"
        timestamp overtime_notified_at "NEW"
        timestamp removed_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id
        string actor_role
        string action "TEMPORARY_OUT | RETURN_BACK | REDUCE_TIME | FORCE_RELEASE_AWAY | VISITOR_OVERTIME"
        string entity_type
        uuid entity_id
        timestamp timestamp
    }
```

---

## 5. State Machine Diagrams

### 5.1 Seat Desk & Booking Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE
    AVAILABLE --> LOCKED : Student initiates booking (Redis 7-min TTL)
    LOCKED --> AVAILABLE : 7-min TTL expires or cancelled
    LOCKED --> BOOKED : Payment / Free Pass Confirmed
    BOOKED --> IN_USE : QR / Passcode Scanned at Gate
    BOOKED --> AVAILABLE : Student cancels before start (Refund / Credit)
    
    IN_USE --> TEMPORARY_OUT : Student marks "Temporary Out" (Reason logged)
    TEMPORARY_OUT --> IN_USE : Student taps "I'm Back" (Resets away timer)
    TEMPORARY_OUT --> AVAILABLE : Away > 45m (Owner force-release or Auto-vacate)
    
    IN_USE --> IN_USE : Student reduces session time (valid_until shortened)
    IN_USE --> COMPLETED : Student Self-Vacates OR Time Expires
    COMPLETED --> AVAILABLE : Instant STOMP Broadcast
```

### 5.2 30-Minute Book Issue Visitor State Machine

```mermaid
stateDiagram-v2
    [*] --> CHECKED_IN : Arrives at Desk (Purpose: BOOK_ISSUE, Window: 30m)
    CHECKED_IN --> ACTIVE_VISIT : Timer Running (0 - 25 mins)
    ACTIVE_VISIT --> WARNING_ALERT : Elapsed > 25 mins (5m remaining alert)
    ACTIVE_VISIT --> COMPLETED : Exits Desk within 30 mins (Books Issued/Returned)
    ACTIVE_VISIT --> OVERTIME_ALERT : Elapsed > 30 mins (Desk Overtime Red Alert)
    OVERTIME_ALERT --> COMPLETED : Desk Owner confirms checkout
```

---

## 6. End-to-End Sequence Diagrams

### 6.1 7-Minute Seat Freeze & Booking Confirmation

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Frontend as Student App (Vite)
    participant API as Spring Boot Backend
    participant Redis as Redis Lock Engine
    participant DB as PostgreSQL DB
    participant WS as WebSocket Broadcaster

    Student->>Frontend: Selects Seat (e.g. S-12)
    Frontend->>API: POST /api/v1/resources/lock {resourceId, resourceType: "SEAT"}
    API->>API: Verify Single Active Seat Rule & Gender Policy
    API->>Redis: SETNX LOCK:SEAT:S-12 token EX 420 (7 mins)
    alt Lock Acquired
        Redis-->>API: SUCCESS (Token generated)
        API->>DB: UPDATE seat_desks SET current_status = 'LOCKED'
        API->>WS: Broadcast /topic/library/{id}/seats (S-12 = LOCKED)
        API-->>Frontend: 200 OK {lockToken, expiresIn: 420}
        Frontend->>Frontend: Start 7-minute countdown bar
    else Already Locked
        Redis-->>API: FAILURE (Key exists)
        API-->>Frontend: 409 Conflict ("ALREADY_LOCKED")
    end

    alt Student Completes Checkout within 7 mins
        Student->>Frontend: Confirm & Pay (Free Pass / UPI)
        Frontend->>API: POST /api/v1/bookings/checkout {lockToken, seatId}
        API->>DB: INSERT INTO bookings (status = 'BOOKED')
        API->>DB: UPDATE seat_desks SET current_status = 'BOOKED'
        API->>Redis: DEL LOCK:SEAT:S-12
        API->>WS: Broadcast /topic/library/{id}/seats (S-12 = BOOKED)
        API-->>Frontend: 200 OK (Booking Pass with Dynamic QR)
    else 7-Minute Timer Expires
        Redis-->>API: TTL Eviction Event (Expired)
        API->>DB: UPDATE seat_desks SET current_status = 'AVAILABLE'
        API->>WS: Broadcast /topic/library/{id}/seats (S-12 = AVAILABLE)
    end
```

### 6.2 Temporary Out, Hourly Warning & Owner Force Release

```mermaid
sequenceDiagram
    autonumber
    actor Student
    actor Owner
    participant API as Spring Boot Backend
    participant Job as SessionMonitoringJob
    participant DB as PostgreSQL DB
    participant WS as WebSocket Broadcaster

    Student->>API: POST /api/v1/bookings/{id}/temporary-out {reason: "LUNCH_BREAK"}
    API->>DB: UPDATE bookings SET is_temporarily_out = TRUE, stepped_out_at = NOW(), stepped_out_reason = 'LUNCH_BREAK'
    API->>DB: UPDATE seat_desks SET current_status = 'TEMPORARY_OUT'
    API->>WS: Broadcast (Seat = TEMPORARY_OUT, reason: "LUNCH_BREAK")
    API-->>Student: 200 OK (Away timer active)

    Note over Job,DB: Background Sweeper checks every 60 seconds
    Job->>DB: SELECT * FROM bookings WHERE is_temporarily_out = TRUE AND stepped_out_at <= NOW() - 30 mins
    alt Away > 30 Mins (Warning Stage)
        Job->>Student: Push Notification ("You have been away for 30m. Return to seat within 15m.")
        Job->>DB: UPDATE bookings SET away_warning_notified_at = NOW()
    end

    alt Away > 45 Mins & Student does not return
        Owner->>API: POST /api/v1/bookings/{id}/admin/force-release-away
        API->>DB: UPDATE bookings SET status = 'COMPLETED', vacated_via = 'ADMIN_EXCESSIVE_AWAY'
        API->>DB: UPDATE seat_desks SET current_status = 'AVAILABLE'
        API->>WS: Broadcast (Seat = AVAILABLE)
        API->>Student: Push Notification ("Your seat was released due to exceeding the 45m away limit.")
        API-->>Owner: 200 OK (Seat freed)
    end
```

### 6.3 Reduce Booking Time & Queue Handover

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant API as Spring Boot Backend
    participant Queue as SeatQueueService
    participant DB as PostgreSQL DB
    participant WS as WebSocket Broadcaster

    Student->>API: POST /api/v1/bookings/{id}/reduce-time {reduceMinutes: 60}
    API->>DB: SELECT valid_until, checked_in_at FROM bookings WHERE id = :id
    API->>DB: UPDATE bookings SET valid_until = valid_until - INTERVAL '60 minutes', reduced_by_minutes = reduced_by_minutes + 60, time_reduced_at = NOW()
    API-->>Student: 200 OK ("Session shortened by 60 mins. Thank you for freeing space!")
    
    API->>Queue: checkAndOfferFreedSlot(libraryId, seatId, newValidUntil)
    alt Waiting Students in FIFO Queue
        Queue->>DB: UPDATE seat_queue_entries SET status = 'OFFERED', offer_expires_at = NOW() + 2 mins WHERE id = :nextStudent
        Queue->>WS: Push Seat Offer Notification to Next Student in Queue
    end
```

---

## 7. REST API Interface Specification

### 7.1 Student Session Management APIs

#### `POST /api/v1/bookings/{id}/temporary-out`
Marks the current active booking as temporarily away.
- **Security:** `@PreAuthorize("hasRole('STUDENT')")`
- **Request Body:**
```json
{
  "reason": "LUNCH_BREAK",
  "notes": "Stepping out for lunch at canteen",
  "maxAwayMinutes": 45
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Temporary away status logged.",
  "data": {
    "bookingId": "c56a4180-65aa-42ec-a945-5fd21dec0538",
    "status": "TEMPORARY_OUT",
    "steppedOutAt": "2026-10-30T13:45:00Z",
    "maxAwayMinutes": 45
  }
}
```

#### `POST /api/v1/bookings/{id}/return-back`
Restores the booking status to `IN_USE` upon the student's return.
- **Security:** `@PreAuthorize("hasRole('STUDENT')")`
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Welcome back! Seat status restored to active.",
  "data": {
    "bookingId": "c56a4180-65aa-42ec-a945-5fd21dec0538",
    "status": "IN_USE",
    "awayDurationMinutes": 22
  }
}
```

#### `POST /api/v1/bookings/{id}/reduce-time`
Allows a student to shorten their booking end time when leaving early.
- **Security:** `@PreAuthorize("hasRole('STUDENT')")`
- **Request Body:**
```json
{
  "reduceMinutes": 60,
  "reason": "Finished studies early"
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Booking duration shortened by 60 minutes. Seat slot released for waiting students.",
  "data": {
    "bookingId": "c56a4180-65aa-42ec-a945-5fd21dec0538",
    "originalValidUntil": "2026-10-30T18:00:00Z",
    "newValidUntil": "2026-10-30T17:00:00Z",
    "reducedByMinutes": 60
  }
}
```

---

### 7.2 Admin & Library Owner APIs

#### `POST /api/v1/bookings/{id}/admin/force-release-away`
Forces the release of a seat when a student has exceeded their allowed temporary away threshold.
- **Security:** `@PreAuthorize("hasAnyRole('OWNER', 'STAFF', 'SUPER_ADMIN')")`
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Seat successfully released and made available for other students.",
  "data": {
    "bookingId": "c56a4180-65aa-42ec-a945-5fd21dec0538",
    "seatCode": "S-14",
    "status": "COMPLETED",
    "vacatedVia": "ADMIN_FORCE_RELEASE_AWAY"
  }
}
```

#### `POST /api/v1/partner/private-libraries/{id}/visitor-temp-passes`
Issues a purpose-categorized visitor pass.
- **Security:** `@PreAuthorize("hasAnyRole('OWNER', 'STAFF')")`
- **Request Body:**
```json
{
  "name": "Arjun Sharma",
  "phoneNumber": "+919876543210",
  "purpose": "BOOK_ISSUE",
  "windowMinutes": 30,
  "notes": "Borrowing General Studies Vol 1"
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Visitor pass created successfully with 30-minute circulation window.",
  "data": {
    "id": "71a29340-9b4e-4f1b-871d-541997d91cb3",
    "purpose": "BOOK_ISSUE",
    "windowMinutes": 30,
    "validFrom": "2026-10-30T13:30:00Z",
    "validUntil": "2026-10-30T14:00:00Z"
  }
}
```

---

## 8. Scheduled Background Monitoring Jobs

### 8.1 `SessionMonitoringJob` Specifications

Runs every 60 seconds (`@Scheduled(fixedDelay = 60000)`):

1. **Task 1: 15-Minute Ending-Soon Reminder**:
   - Query: `valid_until BETWEEN NOW() AND NOW() + INTERVAL '15 minutes' AND ending_soon_notified_at IS NULL AND status = 'IN_USE'`
   - Action: Pushes alert: *"Your study session at Seat {seatCode} ends in 15 minutes. Prepare to vacate or check if extension is available."*
   - Update: `ending_soon_notified_at = NOW()`

2. **Task 2: Hourly Away Warning for Temporarily Out Students**:
   - Query: `is_temporarily_out = TRUE AND stepped_out_at <= NOW() - INTERVAL '30 minutes' AND away_warning_notified_at IS NULL AND status = 'IN_USE'`
   - Action: Pushes alert: *"Warning: You have been away from Seat {seatCode} for >30 minutes. Please return within 15 minutes to avoid automatic seat release."*
   - Update: `away_warning_notified_at = NOW()`

3. **Task 3: Auto-Release on Excessive Away Absence**:
   - Query: `is_temporarily_out = TRUE AND stepped_out_at <= NOW() - (max_away_minutes * INTERVAL '1 minute') AND status = 'IN_USE'`
   - Action: Sets `status = 'COMPLETED'`, `actual_vacated_at = NOW()`, `vacated_via = 'SYSTEM_EXCESSIVE_AWAY'`. Reverts seat to `AVAILABLE` and broadcasts via WebSocket.

4. **Task 4: Visitor 30-Minute Circulation Overtime Alert**:
   - Query: `purpose = 'BOOK_ISSUE' AND checked_in_at <= NOW() - (window_minutes * INTERVAL '1 minute') AND removed_at IS NULL AND overtime_notified_at IS NULL`
   - Action: Alerts library owner desk pop-up: *"Visitor {name} has exceeded the 30-minute book issue limit."*
   - Update: `overtime_notified_at = NOW()`

---

## 9. Testing & Verification Strategy

1. **Concurrency Lock Collision Test**: Verify 10 concurrent requests to lock the same seat result in 1 HTTP 200 and 9 HTTP 409 Conflict responses.
2. **7-Minute Auto-Release Test**: Verify unconfirmed locked seats revert to `AVAILABLE` exactly when Redis TTL expires.
3. **Away Timer & Force Release Test**: Verify student stepping out transitions seat to `TEMPORARY_OUT`, starts timer, and enables owner force-release after threshold.
4. **Duration Reduction Test**: Verify reducing booking duration updates `valid_until` and triggers FIFO queue notification for the freed interval.
5. **Visitor 30-Min Window Test**: Verify `BOOK_ISSUE` visitors receive overtime flags at minute 31.
