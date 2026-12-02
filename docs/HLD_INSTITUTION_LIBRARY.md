# EduGlobin — High-Level Design (HLD)
## Institution Library Management System

> **Scope**: Exclusive architectural specification for the **Institution (College / University / Campus Department)** vertical (`library_category = 'INSTITUTE'`) of EduGlobin.

**Document Version**: 2.0  
**Status**: Approved High-Level Architecture  
**Target Stack**: React 19 + TypeScript + Vite | Spring Boot 3.4 (Java 21) | PostgreSQL 15 + PostGIS | Redis 7 | STOMP WebSockets | Supabase Auth  

---

## 1. System Overview & Strategic Purpose

EduGlobin Institution Library is a **high-concurrency, real-time campus seat allocation, session tracking, and resource management system** designed specifically for universities, colleges, and academic institutions. 

Unlike commercial private study halls (which operate on monthly fixed-desk rentals) or municipal public libraries (which run on generic entry logs), campus libraries face unique academic pressures:
* **Severe peak-demand spikes** during exam semesters, midterm weeks, and assignment deadlines.
* **Seat hogging and ghost occupancy** where students reserve desks with personal belongings and vanish for hours.
* **Strict departmental and institutional identity** requirements (college ID format verification, student email domain gating, gender-specific quiet study zones).
* **Dynamic turnover needs**, requiring flexible multi-hour study sessions (30 to 240 minutes), rapid check-in verification, automated queue re-allocations, and fast-track visitor access for book circulation.

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        INSTITUTION VERTICAL ECOSYSTEM                          │
├──────────────────────┬─────────────────────────────┬────────────────────────────┤
│     STUDENTS         │     CAMPUS LIBRARIANS       │      CAMPUS VISITORS       │
│ • Domain-gated login │ • Live Occupancy Dashboard  │ • 30-min Book Issue Pass   │
│ • Visual Seat Matrix │ • Walk-in POS / Instant Desk│ • Faculty / Guest Meeting  │
│ • 7-Min Freeze Hold  │ • Away Overstay Force-Clear │ • Walk-in Study Trials     │
│ • Self-Vacate/Reduce │ • Circulation Issue/Return  │ • Overtime Alerts          │
│ • Temporary Out Logs │ • Attendance & Audit Logs   │ • Pass Verification Gate  │
└──────────────────────┴─────────────────────────────┴────────────────────────────┘
```

### Key Differentiators: Institution vs Private / Public Libraries

| Dimension | Private Commercial Libraries | Municipal / Public Libraries | EduGlobin Institution Library |
|:---|:---|:---|:---|
| **Booking Model** | Full-day / Monthly fixed shift | Free-for-all walk-in seating | **Dynamic Flexible Slots (30–240 min)** + Fixed Shift pre-booking |
| **Identity & Gating** | Phone OTP / Govt ID KYC | Basic visitor sign-in | **Institutional Email Domain Gating + College ID Regex** |
| **Concurrency Rule** | One user can buy multiple seats | Not tracked | **Single Active Seat Rule** (Strictly 1 seat per student campus-wide) |
| **High Demand Handling**| Sold out / Waitlist manual call | Overcrowding / Turn away | **Automated FIFO Queue** with 2-minute claim windows |
| **Daily Utilization** | Unlimited hours purchased | Library operating hours | **Daily Quota Ceiling (`max_daily_minutes_per_student`)** |
| **Away Tracking** | Ignored by management | Manual librarian sweeps | **Digital "Temporary Out" with Reason + Hour-based Auto-Vacate** |
| **Circulation / Visitors**| No library book circulation | Traditional library card | **Integrated 30-Min Book Issue Pass + Fast-track Circulation Log** |
| **Session Control** | No refund on early leave | Walk out without check-out | **Student Early Release ("Reduce Time")** returning slot to queue |

---

## 2. Comprehensive Requirements Matrix & Functional Mapping

| # | Feature Requirement | Architectural Solution | Core Component / Engine |
|:--|:--------------------|:-----------------------|:------------------------|
| **1** | **Map Lib** | Campus map and department navigation with PostGIS spatial indexing (`ST_DWithin`, `ST_DistanceSphere`); interactive floor-wise library pins displaying real-time occupancy. | `LocationController`, `SpatialSearchService`, `CampusMap.tsx` |
| **2** | **Seats Matrix** | Interactive 2D SVG/CSS grid showing live desk statuses (`AVAILABLE`, `LOCKED_7MIN`, `BOOKED`, `IN_USE`, `TEMPORARY_OUT`, `MAINTENANCE`) and attributes (AC, Power, Girls Only). | `SeatGrid.tsx`, `SeatDeskRepository`, `SeatStatusBroadcaster` |
| **3** | **Dual Booking Modes** | **Fixed Shifts**: Pre-scheduled shift blocks with a mandatory 30-minute advance pre-booking window.<br>**Custom Flexible Slots**: Continuous intervals (30–240 min) with collision detection and turnover buffer. | `BookingService`, `FlexibleSlotAvailabilityService` |
| **4** | **Fair Allocation** | Single Active Seat validation across the institution; daily usage minute quota; FIFO waitlist queue with 2-minute claim offers; queue-blocked extension top-ups. | `SingleActiveSeatRuleService`, `SeatQueueService`, `SessionTopupService` |
| **5** | **Check-in & Check-out** | QR scan or 8-character numeric OTP at desk gate; unilateral student self-vacate endpoint instantly clearing seat state and triggering queue promotion. | `LockerService`, `BookingController (/vacate-self)`, `AuditLog` |
| **6** | **7-Min Seat Freeze** | Redis distributed lock (`SETNX` with 420-second TTL) holding the desk atomically during checkout. Auto-eviction if unconfirmed; transitions to `BOOKED` on payment/confirmation. | `ResourceLockService`, `RedisTemplate`, `SeatLockCleanupJob` |
| **7** | **Real-Time Monitoring** | Active session stopwatch calculating `time_spent_minutes = EXTRACT(EPOCH FROM (NOW() - checked_in_at))/60`; live progress bars via STOMP WebSockets. | `SessionMonitoringJob`, `StudentDashboardPage.tsx`, `OwnerPortalPage.tsx` |
| **8** | **Hour-Based Away Warning** | Automated cron sweep evaluating desks in `TEMPORARY_OUT` status; triggers high-priority warning notification at 30 min and auto-vacates at 45 min. | `SessionMonitoringJob` (`detectExcessiveAwayStudents`) |
| **9** | **Temporary Out with Reason** | Modal action for students to declare departure reason (`WASHROOM`, `LUNCH_BREAK`, `PHONE_CALL`, `URGENT_WORK`, `FACULTY_MEETING`); live away timer displayed on librarian console. | `BookingController (/temporary-out)`, `temporary_out_logs` |
| **10**| **Student Features** | Interactive desk picker, instant QR pass with dynamic payload, session reduction tool ("Reduce Time") allowing students to release remaining time early. | `StudentDashboardPage.tsx`, `BookingService (/reduce-time)` |
| **11**| **Librarian / Admin Command** | Historical student audit logs; on-spot walk-in POS desk allocation (instant offline assignment); automated 15-minute ending alert; 1-click force remove for unauthorized absence. | `OwnerPortalPage.tsx`, `WalkInAssignmentService`, `OverstayService` |
| **12**| **Visitor Management** | Fast-track passes without fixed desk allocation: **Book Issue** (strict 30-min window with overtime alert), **Meeting Room**, and **Study Trial Pass**. | `VisitorController`, `visitor_temp_passes`, `ItemLogController` |

---

## 3. High-Level System Architecture

The EduGlobin Institution subsystem uses a high-throughput, event-driven reactive architecture designed to maintain sub-second seat status synchronization across hundreds of concurrent campus clients.

```mermaid
graph TD
    subgraph ClientLayer ["Client Presentation Tier (React 19 + Vite)"]
        StudentApp["Student Portal\n(Desk Search, Map, Live Pass, Reduce Time)"]
        LibrarianApp["Librarian / Staff Console\n(Live Floor Matrix, Walk-in POS, Force Clear)"]
        KioskApp["Library Entrance Kiosk\n(QR Scanner, 30-min Visitor Pass Issuer)"]
    end

    subgraph GatewayLayer ["Edge & Security Gateway"]
        CaddyProxy["Caddy Edge Proxy\n(TLS Termination, Rate Limiting, HTTP/2)"]
        SupabaseJWT["Supabase Auth Engine\n(College Domain JWTs, Role Claims)"]
    end

    subgraph ServiceLayer ["Spring Boot 3.4 Application Cluster"]
        BookingEngine["Booking & Reservation Service\n(Fixed Shifts & Flexible Intervals)"]
        LockManager["Distributed Lock Manager\n(7-Min Redis Atomic Locks)"]
        QueueEngine["Fair Allocation & FIFO Queue\n(2-Min Auto-Offer Orchestrator)"]
        MonitoringEngine["Real-Time Session Tracker\n(Stopwatch, Away Warnings, Auto-Vacate)"]
        CirculationEngine["Circulation & Item Logger\n(Fast Issue/Return Ledger)"]
        VisitorEngine["Visitor Access Controller\n(30-Min Book Issue & Meeting Passes)"]
        WebSocketBroker["STOMP WebSocket Engine\n(/topic/library/{id}/seats)"]
    end

    subgraph PersistenceLayer ["Persistence & Fast Cache Tier"]
        PostgresDB[("PostgreSQL 15 + PostGIS\n• libraries, seat_desks\n• bookings, queue_entries\n• student_library_profiles\n• visitor_temp_passes")]
        RedisStore[("Redis 7 In-Memory Cluster\n• LOCK:SEAT:{seatId} (420s TTL)\n• Active Session Cache\n• Queue Ephemeral Tokens")]
    end

    StudentApp -->|HTTPS / WSS| CaddyProxy
    LibrarianApp -->|HTTPS / WSS| CaddyProxy
    KioskApp -->|HTTPS| CaddyProxy

    CaddyProxy -->|Validate JWT| SupabaseJWT
    CaddyProxy --> ServiceLayer

    BookingEngine --> LockManager
    LockManager -->|SETNX 420s| RedisStore
    BookingEngine --> PostgresDB
    QueueEngine --> PostgresDB
    MonitoringEngine --> PostgresDB
    MonitoringEngine --> WebSocketBroker
    CirculationEngine --> PostgresDB
    VisitorEngine --> PostgresDB

    WebSocketBroker -->|Push Seat Delta Updates| StudentApp
    WebSocketBroker -->|Push Live Status & Overstays| LibrarianApp
```

---

## 4. Entity-Relationship Data Model & Database Catalog

The schema enforces strict referential integrity, historical audit logging, and concurrency control.

```mermaid
erDiagram
    LIBRARIES ||--o{ SEAT_DESKS : contains
    LIBRARIES ||--o{ STUDENT_LIBRARY_PROFILES : registers
    LIBRARIES ||--o{ BOOKINGS : hosts
    LIBRARIES ||--o{ SEAT_QUEUE_ENTRIES : waitlists
    LIBRARIES ||--o{ VISITOR_TEMP_PASSES : admits
    LIBRARIES ||--o{ ITEM_LOG_ENTRIES : circulates

    STUDENT_LIBRARY_PROFILES ||--o{ BOOKINGS : places
    STUDENT_LIBRARY_PROFILES ||--o{ SEAT_QUEUE_ENTRIES : joins
    STUDENT_LIBRARY_PROFILES ||--o{ ITEM_LOG_ENTRIES : borrows

    SEAT_DESKS ||--o{ BOOKINGS : allocated_to
    BOOKINGS ||--o{ TEMPORARY_OUT_LOGS : records_away

    LIBRARIES {
        uuid id PK
        string name
        string library_category "INSTITUTE"
        string allowed_email_domain "@college.edu"
        string institute_id_format_regex "^[0-9]{2}[A-Z]{3}[0-9]{4}$"
        int min_booking_minutes "30"
        int max_booking_minutes "240"
        int max_daily_minutes_per_student "360"
        int advance_booking_max_minutes "120"
        int turnover_buffer_minutes "5"
        time operating_hours_start "08:00"
        time operating_hours_end "22:00"
    }

    STUDENT_LIBRARY_PROFILES {
        uuid id PK
        uuid student_id FK
        uuid library_id FK
        string institute_email
        string institute_id_number
        string branch
        string year
        string gender "MALE | FEMALE | OTHER"
        boolean institute_email_verified
    }

    SEAT_DESKS {
        uuid id PK
        uuid library_id FK
        string desk_number
        int row_idx
        int col_idx
        boolean has_power_socket
        boolean is_ac_zone
        boolean is_girls_only
        string current_status "AVAILABLE | LOCKED | BOOKED | IN_USE | TEMPORARY_OUT | MAINTENANCE"
    }

    BOOKINGS {
        uuid id PK
        uuid library_id FK
        uuid seat_id FK
        uuid student_id FK
        string booking_type "FIXED_SHIFT | FLEXIBLE_SLOT | ON_SPOT_WALKIN"
        timestamp start_time
        timestamp end_time
        string status "CONFIRMED | CHECKED_IN | TEMPORARY_OUT | COMPLETED | CANCELLED | FORCE_VACATED"
        timestamp checked_in_at
        timestamp checked_out_at
        int actual_time_spent_minutes
        boolean is_temporarily_out
        timestamp stepped_out_at
        string stepped_out_reason
        string vacate_passcode
    }

    SEAT_QUEUE_ENTRIES {
        uuid id PK
        uuid library_id FK
        uuid student_id FK
        string seat_preference "ANY | POWER | GIRLS_ONLY"
        int requested_duration_minutes
        string status "WAITING | OFFERED | CLAIMED | EXPIRED | CANCELLED"
        uuid offered_seat_id FK
        timestamp offer_expires_at
        timestamp created_at
    }

    TEMPORARY_OUT_LOGS {
        uuid id PK
        uuid booking_id FK
        string reason "WASHROOM | LUNCH_BREAK | PHONE_CALL | URGENT_WORK"
        timestamp stepped_out_at
        timestamp returned_at
        int duration_minutes
        boolean auto_vacated
    }

    VISITOR_TEMP_PASSES {
        uuid id PK
        uuid library_id FK
        string visitor_name
        string visitor_phone
        string purpose "BOOK_ISSUE | MEETING | STUDY"
        timestamp check_in_time
        timestamp check_out_time
        int max_allowed_minutes "30 for BOOK_ISSUE"
        string status "ACTIVE | COMPLETED | OVERTIME"
    }

    ITEM_LOG_ENTRIES {
        uuid id PK
        uuid library_id FK
        uuid student_library_profile_id FK
        string item_name
        string action "ISSUED | RETURNED"
        uuid verified_by_id FK
        timestamp created_at
    }
```

---

## 5. Core Operational Engines & Workflows

### 5.1. 7-Minute Atomic Seat Freeze (Anti-Double-Booking Protocol)

When a student initiates a reservation for a desk, the system guarantees zero race conditions using a distributed lock backed by Redis with atomicity:

```
Student Clicks "Reserve"
        │
        ▼
POST /api/v1/institution/bookings/freeze-seat
        │
        ▼
Spring Boot ResourceLockService
        │
        ├── Key: LOCK:SEAT:{seatId}
        ├── Value: {studentId}:{timestamp}
        └── Command: SETNX LOCK:SEAT:{seatId} ... EX 420 (7 minutes)
        │
   ┌────┴───────────────────────────┐
   │ Success (Key acquired)          │ Failed (Key exists)
   ▼                                 ▼
1. Mark seat status: LOCKED_7MIN   Return HTTP 409 Conflict
2. Broadcast STOMP WebSocket:       "Seat is currently on hold by another student"
   /topic/library/{id}/seats
3. Start client 7-minute countdown
        │
   ┌────┴───────────────────────────────┐
   │ Student confirms within 7 mins      │ Timer reaches 00:00 without confirmation
   ▼                                     ▼
1. Commit SQL Booking: CONFIRMED       1. Redis key evicts automatically (TTL expiration)
2. Seat transitions to BOOKED          2. Sweeper / Redis keyspace notification fires
3. Evict Redis Lock key                3. Seat status reverts: AVAILABLE
4. Issue QR Pass to student            4. Broadcast STOMP WebSocket delta to all clients
```

### 5.2. Flexible Slot Collision & Availability Algorithm

Institution libraries allow continuous dynamic interval reservations (e.g., 09:15 to 11:45). To prevent interval overlapping and guarantee desk turnover sanitation, the engine executes strict boundary checking:

$$\text{Requested Interval: } [T_{\text{start}}, T_{\text{end}}]$$
$$\text{Buffered Reservation: } [T_{\text{start}} - \Delta_{\text{buffer}}, T_{\text{end}} + \Delta_{\text{buffer}}]$$

Where $\Delta_{\text{buffer}} = \text{turnover\_buffer\_minutes}$ (Default: 5 minutes).

A seat desk is deemed **UNAVAILABLE** if any existing booking overlaps:
$$\exists B \in \text{Bookings}(seat) \text{ such that } B.\text{status} \in \{\text{CONFIRMED}, \text{CHECKED\_IN}, \text{TEMPORARY\_OUT}\}$$
$$\text{AND } \max(B.\text{start\_time}, T_{\text{start}}) < \min(B.\text{end\_time} + \Delta_{\text{buffer}}, T_{\text{end}} + \Delta_{\text{buffer}})$$

### 5.3. Fair Allocation & FIFO Queue Engine

When all desks meeting a student's criteria are occupied, the student enters the institutional FIFO queue.

```mermaid
sequenceDiagram
    autonumber
    actor S as Waiting Student
    participant Q as SeatQueueService
    participant DB as PostgreSQL
    participant SCH as 30s Queue Sweeper
    participant WS as WebSocket Engine
    actor O as Current Occupant

    S->>Q: POST /api/v1/institution/queue/join (preference: POWER, 120 min)
    Q->>DB: INSERT INTO seat_queue_entries (status='WAITING')
    Q-->>S: Enqueued at Position #3

    Note over O,DB: Current Occupant vacates early or session ends
    O->>DB: POST /vacate-self (Seat #D-12 freed)
    
    SCH->>DB: Find oldest WAITING student matching D-12 criteria
    DB-->>SCH: Match: Student S (FIFO Rank 1)
    SCH->>DB: UPDATE seat_queue_entries SET status='OFFERED', offered_seat_id='D-12', offer_expires_at=NOW()+INTERVAL '2 min'
    SCH->>WS: Push Notification to S ("Seat D-12 offered! Claim within 2:00 mins")
    
    alt Student Claims within 2 Minutes
        S->>Q: POST /api/v1/institution/queue/claim
        Q->>DB: Convert to BOOKING (status='CONFIRMED')
        Q->>DB: UPDATE seat_queue_entries SET status='CLAIMED'
        Q-->>S: Booking Confirmed! QR Pass Generated
    else 2-Minute Window Expires
        SCH->>DB: UPDATE seat_queue_entries SET status='EXPIRED'
        SCH->>DB: Find NEXT waiting student in queue
        SCH->>WS: Push offer to next student
    end
```

### 5.4. Check-In, Session Monitoring, and "Temporary Out" Lifecycle

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Initialization

    AVAILABLE --> LOCKED_7MIN: Student clicks "Hold Seat" (Redis SETNX 420s)
    LOCKED_7MIN --> AVAILABLE: Timer expires (7 mins without confirmation)
    LOCKED_7MIN --> BOOKED: Confirmed by student

    BOOKED --> IN_USE: Gate QR Scan / Passcode Check-In
    BOOKED --> AVAILABLE: No-show timeout (15 mins past start)

    IN_USE --> TEMPORARY_OUT: Student clicks "Step Out" (Selects reason)
    TEMPORARY_OUT --> IN_USE: Student returns & scans QR / clicks "Return"
    
    TEMPORARY_OUT --> WARNING_DISPATCHED: Stepped out > 30 minutes (Push warning)
    WARNING_DISPATCHED --> IN_USE: Student returns before 45 minutes
    WARNING_DISPATCHED --> FORCE_VACATED: Stepped out > 45 minutes (Auto-vacated)

    IN_USE --> COMPLETED: Scheduled end time reached
    IN_USE --> COMPLETED: Student clicks "Reduce Time / Vacate Early"
    IN_USE --> FORCE_VACATED: Librarian force-removes occupant

    FORCE_VACATED --> AVAILABLE: Seat instantly cleared for queue/walk-in
    COMPLETED --> AVAILABLE: Seat sanitization buffer elapsed
```

### 5.5. Student Early Release: "Wants to Reduce Time"

To eliminate unused desk reservations when students finish their studies ahead of schedule:
1. Active student opens `StudentDashboardPage.tsx`.
2. Clicks **"Reduce Time / Vacate Early"**.
3. Selects new end time (e.g., immediate release or in 15 minutes).
4. System updates $B.\text{end\_time} = \text{NOW}()$.
5. Recalculates $B.\text{actual\_time\_spent\_minutes}$.
6. Re-credits the student's daily quota ceiling:
   $$\text{Remaining Daily Allowance} = \text{max\_daily\_minutes} - \sum \text{actual\_minutes\_spent}$$
7. The seat immediately transitions to `AVAILABLE` and triggers the FIFO Queue engine to offer the newly available slot to waiting students.

### 5.6. Purpose-Driven Visitor Passes & Circulation Integration

The institution library supports fast-track walk-in passes without assigning desks:

```
┌────────────────────────────────────────────────────────────────────────┐
│                     INSTITUTION VISITOR SUITE                          │
├────────────────────────────────────────────────────────────────────────┤
│ 1. BOOK ISSUE / RETURN PASS (Strict 30-Minute Operational Window)      │
│    • Designed for students/faculty entering solely to borrow/return.   │
│    • No study desk allocated (keeps desk occupancy 100% efficient).    │
│    • Overstay Detection: Auto-alert triggered if in library > 30 mins. │
│    • Integrated with `item_log_entries` for 1-click issue/return.     │
├────────────────────────────────────────────────────────────────────────┤
│ 2. MEETING / GROUP STUDY PASS                                          │
│    • Allocated to Discussion Rooms / Collaborative Pods (Room level).  │
│    • Multi-student pass tethered to lead student's College ID.         │
├────────────────────────────────────────────────────────────────────────┤
│ 3. WALK-IN TRIAL STUDY PASS                                            │
│    • Single-session pass for visiting researchers or guest scholars.   │
│    • Requires Librarian manual override and sponsor approval.         │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 6. End-to-End API Specifications

### 6.1. Student Desk Discovery & Booking Endpoints

```http
### 1. Fetch Interactive Seat Matrix with Real-Time Statuses
GET /api/v1/institution/libraries/{libraryId}/seat-map
Authorization: Bearer <Supabase_JWT>
Response 200 OK:
{
  "libraryId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "totalDesks": 120,
  "availableCount": 42,
  "inUseCount": 68,
  "temporaryOutCount": 6,
  "lockedCount": 4,
  "grid": [
    {
      "seatId": "c3a1b2c4-...",
      "deskNumber": "A-01",
      "row": 1,
      "col": 1,
      "hasPower": true,
      "isAc": true,
      "isGirlsOnly": false,
      "status": "IN_USE",
      "occupiedUntil": "2026-10-30T16:30:00Z",
      "isTemporarilyOut": false
    },
    {
      "seatId": "e5f6g7h8-...",
      "deskNumber": "A-02",
      "row": 1,
      "col": 2,
      "hasPower": true,
      "isAc": true,
      "isGirlsOnly": false,
      "status": "TEMPORARY_OUT",
      "steppedOutReason": "LUNCH_BREAK",
      "steppedOutMinutesAgo": 18
    }
  ]
}

### 2. Atomic 7-Minute Seat Freeze Hold
POST /api/v1/institution/bookings/freeze-seat
Content-Type: application/json
Authorization: Bearer <Supabase_JWT>
{
  "libraryId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "seatId": "d1e2f3a4-...",
  "startTime": "2026-10-30T15:00:00Z",
  "durationMinutes": 120
}
Response 200 OK:
{
  "lockAcquired": true,
  "seatId": "d1e2f3a4-...",
  "freezeExpiresAt": "2026-10-30T14:09:43Z",
  "secondsRemaining": 420
}

### 3. Confirm Frozen Booking
POST /api/v1/institution/bookings/confirm
Content-Type: application/json
Authorization: Bearer <Supabase_JWT>
{
  "seatId": "d1e2f3a4-...",
  "instituteIdNumber": "23BCS1042",
  "bookingType": "FLEXIBLE_SLOT"
}
Response 201 Created:
{
  "bookingId": "a1b2c3d4-...",
  "status": "CONFIRMED",
  "qrPasscode": "EDG-8921-X",
  "startTime": "2026-10-30T15:00:00Z",
  "endTime": "2026-10-30T17:00:00Z"
}

### 4. Reduce Time / Early Release
PATCH /api/v1/institution/bookings/{bookingId}/reduce-time
Content-Type: application/json
Authorization: Bearer <Supabase_JWT>
{
  "newEndTime": "2026-10-30T15:45:00Z",
  "releaseReason": "Finished laboratory assignment early"
}
Response 200 OK:
{
  "bookingId": "a1b2c3d4-...",
  "updatedEndTime": "2026-10-30T15:45:00Z",
  "minutesSaved": 75,
  "dailyQuotaRecreditedMinutes": 75
}
```

### 6.2. Temporary Out & Session Tracking Endpoints

```http
### 5. Declare Temporary Out with Reason
POST /api/v1/institution/bookings/{bookingId}/temporary-out
Content-Type: application/json
Authorization: Bearer <Supabase_JWT>
{
  "reason": "WASHROOM" // Options: WASHROOM, LUNCH_BREAK, PHONE_CALL, URGENT_WORK, FACULTY_MEETING
}
Response 200 OK:
{
  "status": "TEMPORARY_OUT",
  "steppedOutAt": "2026-10-30T14:15:00Z",
  "maxGraceMinutes": 45,
  "warningThresholdMinutes": 30
}

### 6. Return Back to Seat
POST /api/v1/institution/bookings/{bookingId}/return-back
Authorization: Bearer <Supabase_JWT>
Response 200 OK:
{
  "status": "IN_USE",
  "awayDurationMinutes": 14,
  "message": "Welcome back! Away timer halted."
}
```

### 6.3. Librarian / Admin Management Endpoints

```http
### 7. Instant Walk-in POS Desk Allocation
POST /api/v1/institution/admin/walkin-assign
Content-Type: application/json
Authorization: Bearer <Librarian_JWT>
{
  "libraryId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "seatId": "d1e2f3a4-...",
  "studentCollegeId": "24BEE0412",
  "durationMinutes": 180,
  "verifiedInPerson": true
}
Response 201 Created:
{
  "bookingId": "f9e8d7c6-...",
  "status": "CHECKED_IN",
  "deskNumber": "B-14",
  "checkedInAt": "2026-10-30T14:20:00Z"
}

### 8. 1-Click Force Remove Excessive Away Student
POST /api/v1/institution/admin/seats/{seatId}/force-vacate
Content-Type: application/json
Authorization: Bearer <Librarian_JWT>
{
  "reason": "Absent from desk for 52 minutes (Exceeded 45-min limit)",
  "belongingsClearedToDesk": true
}
Response 200 OK:
{
  "seatId": "d1e2f3a4-...",
  "previousStatus": "TEMPORARY_OUT",
  "currentStatus": "AVAILABLE",
  "queueNotified": true,
  "promotedStudentId": "99a1b2c3-..."
}
```

### 6.4. Visitor Management & Book Circulation Endpoints

```http
### 9. Issue 30-Minute Book Circulation Visitor Pass
POST /api/v1/institution/visitors/issue-pass
Content-Type: application/json
Authorization: Bearer <Librarian_JWT>
{
  "libraryId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "visitorName": "Prof. S. R. Raman",
  "visitorPhone": "+919876543210",
  "purpose": "BOOK_ISSUE",
  "maxAllowedMinutes": 30
}
Response 201 Created:
{
  "passId": "pass-7712",
  "purpose": "BOOK_ISSUE",
  "validUntil": "2026-10-30T14:50:00Z",
  "passcode": "VIS-3021"
}

### 10. Fast Item Issue / Return Ledger
POST /api/v1/institution/circulation/log-item
Content-Type: application/json
Authorization: Bearer <Librarian_JWT>
{
  "libraryId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "studentCollegeId": "23BCS1042",
  "itemName": "Introduction to Algorithms (CLRS) - Copy #4",
  "action": "ISSUED" // ISSUED | RETURNED
}
Response 201 Created:
{
  "logId": "item-9912",
  "action": "ISSUED",
  "timestamp": "2026-10-30T14:25:00Z"
}
```

---

## 7. STOMP WebSocket Protocol & Event Catalog

Real-time floor matrix updates are broadcast over STOMP WebSockets connected to endpoint `/ws`.

### 7.1. Channel Subscriptions
* **Floor Plan Live Delta**: `/topic/library/{libraryId}/seats`
* **Student Personal Session Channel**: `/queue/student/{studentId}/session`
* **Librarian Alerts Channel**: `/topic/library/{libraryId}/admin-alerts`

### 7.2. Sample Payloads

**Seat Status Delta Broadcast (`/topic/library/{libraryId}/seats`)**:
```json
{
  "eventType": "SEAT_STATUS_CHANGED",
  "seatId": "c3a1b2c4-...",
  "deskNumber": "A-01",
  "oldStatus": "LOCKED",
  "newStatus": "IN_USE",
  "isTemporarilyOut": false,
  "steppedOutReason": null,
  "timestamp": "2026-10-30T14:26:00Z"
}
```

**15-Minute Session Ending Warning (`/queue/student/{studentId}/session`)**:
```json
{
  "eventType": "SESSION_ENDING_WARNING",
  "bookingId": "a1b2c3d4-...",
  "minutesRemaining": 15,
  "message": "Your study slot at Desk B-14 expires in 15 minutes. Click here to extend (if no queue) or prepare to vacate."
}
```

**Excessive Away Alert to Librarian (`/topic/library/{libraryId}/admin-alerts`)**:
```json
{
  "eventType": "EXCESSIVE_AWAY_ALERT",
  "seatId": "e5f6g7h8-...",
  "deskNumber": "A-02",
  "studentName": "Karan Sharma (23BCS1042)",
  "steppedOutReason": "LUNCH_BREAK",
  "awayMinutes": 32,
  "actionRecommended": "WARNING_DISPATCHED"
}
```

---

## 8. Automated Background Schedulers & Daemon Workers

| Daemon Job | Cadence | Execution Logic | Failure Action |
|:---|:---|:---|:---|
| **7-Min Redis Lock Sweeper** | Every 30 sec | Verifies orphaned locks where Redis evicted but DB status was lagging; resets seat to `AVAILABLE`. | Auto-corrects DB state and broadcasts WebSocket delta. |
| **No-Show Release Sweeper** | Every 60 sec | Scans bookings with status `CONFIRMED` where `NOW() > start_time + 15 mins` and `checked_in_at IS NULL`. Transitions to `CANCELLED_NO_SHOW` and notifies queue. | Frees desk immediately for waitlisted students. |
| **Away Time & Warning Job** | Every 60 sec | Scans `TEMPORARY_OUT` desks: <br>• At **30 min**: Sends push notification ("15 mins remaining to return").<br>• At **45 min**: Transitions to `FORCE_VACATED`, frees seat, and notifies librarian to clear personal items. | Pushes instant alert to student and librarian console. |
| **15-Min Ending-Soon Notifier**| Every 60 sec | Identifies sessions ending in $[14, 16]$ minutes; dispatches STOMP alert offering early vacate or queue-gated extension. | Non-blocking alert; logged in audit history. |
| **FIFO Queue Offer Expiration**| Every 15 sec | Checks `seat_queue_entries` with status `OFFERED` and `NOW() > offer_expires_at` (2 min TTL). Marks `EXPIRED` and promotes next candidate. | Ensures desks do not remain idle during peak rush. |
| **Visitor 30-Min Overtime Sweep**| Every 60 sec | Flags visitor passes with `purpose = 'BOOK_ISSUE'` where duration $> 30$ minutes. Broadcasts overtime alert to entrance security kiosk. | Displays badge on entrance kiosk monitor. |

---

## 9. Security, Identity & Institutional Policy Rules

### 9.1. College Email Domain & ID Gating
1. **Domain Verification**: Students must authenticate using an email matching `libraries.allowed_email_domain` (e.g., `@bits-pilani.ac.in`, `@iitb.ac.in`).
2. **Format Validation**: Student ID input is matched against `libraries.institute_id_format_regex` during profile upsert.
3. **IRCTC-Style Saved Profile**: Profile fields (`branch`, `year`, `institute_id_number`) are stored in `student_library_profiles` to prevent repeated manual inputs.

### 9.2. Single Active Seat Enforcement
A student is strictly prohibited from having more than one active reservation across the entire campus:
```sql
SELECT COUNT(*) FROM bookings
WHERE student_id = :studentId
  AND status IN ('CONFIRMED', 'CHECKED_IN', 'TEMPORARY_OUT')
  AND (end_time > NOW());
```
If count $> 0$, incoming reservation attempts are rejected with HTTP 422: `"Single Active Seat Rule: You already hold an active seat reservation at Desk [X]"`.

### 9.3. Girls-Only Dedicated Study Zones
* Desks flagged with `is_girls_only = TRUE` are guarded at both the API and database levels.
* During the booking request, `student_library_profiles.gender` is checked.
* Non-female profiles attempting to freeze or book a girls-only desk are rejected with HTTP 403 Forbidden.

---

## 10. Performance, Concurrency & High-Availability Benchmarks

| Metric / Scenario | Target Specification | Architectural Strategy |
|:---|:---|:---|
| **Peak Concurrent Users** | 5,000 active students per campus | Redis-backed caching for seat grids, asynchronous WebSocket push deltas |
| **Seat Hold Lock Latency** | $< 15\text{ ms}$ | Redis `SETNX` atomic commands bypassed from relational disk writes |
| **Matrix State Synchronization** | $< 250\text{ ms}$ end-to-end | STOMP lightweight JSON deltas broadcasted only to active library topic |
| **High Contention Flash Crowd** | 200 clicks/sec on 1 released seat | Strict atomic lock serialization; 1 winner acquires lock, 199 receive immediate 409 Conflict |
| **Spatial Map Coordinate Lookup** | $< 20\text{ ms}$ | PostGIS GIST spatial index on library coordinates (`ST_Point`) |
| **Database Connection Pool** | HikariCP pool (50 min, 100 max) | Prepared statements, read-replicas for analytical reports and audit history |

---

## 11. Conclusion & Implementation Roadmap

The EduGlobin Institution Library Management System solves the critical operational challenges of modern academic libraries: eliminating ghost occupancy, preventing double-bookings with sub-second locks, providing fair access through automated FIFO waitlists, and providing librarians with 1-click controls to maintain high seat availability.

The database migrations (`V10`, `V13`, `V14`, `V17`, `V18`, `V19`), backend services (`BookingService`, `SeatQueueService`, `FlexibleSlotAvailabilityService`, `SingleActiveSeatRuleService`), and frontend interfaces (`SeatGrid.tsx`, `StudentDashboardPage.tsx`, `OwnerPortalPage.tsx`) provide the foundation for immediate deployment across university campuses.
