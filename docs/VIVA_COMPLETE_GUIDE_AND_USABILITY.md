# EduGlobin — Complete Viva, Usability & Operations Guide

## 1. Manual Usability Case (Step-by-Step Walkthrough)

### A. Student Flow (Fixed & Custom Hourly Seat Booking)
1. Open the live frontend: `http://10.1.75.40:3505/`.
2. Sign in with a student account (or register with an institutional email such as `@iitbhilai.ac.in`).
3. Browse available libraries, filter by amenities (power sockets, quiet zone, sofa lounge), and open a library's **Round Hall 2D SVG Seat Map** (`SvgCurvedSeatMap`).
4. Choose **Fixed Shift** (preset morning/afternoon/evening window) **or Custom Hourly Slot** (pick any seat + custom start/end hours; `FlexibleSlotAvailabilityService` validates overlaps in real time).
5. Click a seat to acquire a **420-second (7-minute) Redis distributed hold** (`POST /api/v1/resources/lock`).
6. Complete checkout (`POST /api/v1/bookings/checkout`) to receive an **HMAC-signed QR Pass** and **4-digit Step-In Code**.
7. If the library is full, join the **FairShare Virtual Queue** (`FairShareQueueService`), where priority is computed from exam proximity, smoothed attendance, wait time, and 7-day rotation.

### B. Library Owner ERP Flow
1. Log in as `LIBRARY_OWNER`.
2. Configure desk coordinates `(pos_x, pos_y)`, socket flags, and shifts in the layout editor.
3. At the physical gate, verify arriving students via the **QR Gate Scanner** or **4-digit Step-In Code** (`CheckInService`).
4. Assign walk-in visitors using `WalkInAssignmentService`, and monitor automatic no-show/overstay alerts (`OverstayDetectionJob`).

### C. Admin & Live 72-Hour Simulation Flow
1. Log in as `SUPER_ADMIN` / `STAFF` and open `/tracking` or the **Admin Monitoring Center**.
2. Run the **2-Minute Presentation Demo Mode** (`SCALE=2160`) to replay **72 simulated hours** in 2 minutes, watching live Jain's Fairness Index, Gini coefficient, utilization, and queue metrics update in real time.

### D. Running the 3-Backend Load-Balanced Stack + Grafana Dashboard
1. Launch the scaled stack:
   ```powershell
   docker compose -f docker-compose.scale.yml up -d --build
   ```
2. Exposed endpoints:
   - **Caddy Load Balancer (round-robin `/api/*`, `ip_hash` `/ws/*`):** `http://localhost:80`
   - **Backend Instance 1:** `http://localhost:8081` (`/actuator/health`, `/actuator/prometheus`)
   - **Backend Instance 2:** `http://localhost:8082` (`/actuator/health`, `/actuator/prometheus`)
   - **Backend Instance 3:** `http://localhost:8083` (`/actuator/health`, `/actuator/prometheus`)
   - **Prometheus:** `http://localhost:9090`
   - **Grafana Dashboard:** `http://localhost:3000` (default `admin` / `eduglobin2026` → *EduGlobin → EduGlobin 3-Node Backend & Surge Overview*)

---

## 2. Locking System, Architecture, Scalability & Load Test Summary

### Locking System (Zero Double-Booking)
1. **Layer 1 — Redis Distributed Lock (`ResourceLockService`):** Acquires an atomic key with a **420-second (7-minute) TTL** and UUID `lockToken` (with automatic in-memory **Caffeine** fallback if Redis is unreachable).
2. **Layer 2 — PostgreSQL ACID Overlap Check (`BookingService`):** Inside a database transaction, checks `[start_time, end_time)` overlap on `bookings` so two concurrent checkouts can never commit the same seat and time window.
3. **Auto-Reversion:** Unconfirmed holds expire automatically; `OverstayDetectionJob` and `SessionMonitoringJob` reclaim abandoned seats and push live updates over STOMP (`/ws/seat-updates`).

### System Architecture
- **Client Tier:** React 19 / TypeScript / Vite (`SvgCurvedSeatMap`, Owner ERP, Admin `/tracking`).
- **Auth & Edge:** Supabase Auth (JWT), Spring Security 6 RBAC, Token Bucket Rate Limiter (`r = 500/s`, `C = 2,000`, HTTP `429`).
- **Application Tier:** Spring Boot 3.4.3 on Java 21 Loom Virtual Threads.
- **Cache & Lock Tier:** Redis 7 Alpine (+ Caffeine fallback).
- **Database Tier:** Supabase PostgreSQL 15 + PostGIS (Flyway `V1..V42`).

### Scalability & Real-Time Bottlenecks
- **Horizontal Scaling:** Stateless JWT auth + shared Redis + shared PostgreSQL allow `backend-1`, `backend-2`, and `backend-3` to scale behind Caddy.
- **Known Bottlenecks / Trade-offs:**
  1. **Single-Instance Rate Limiter:** `TokenBucketRateLimiter` is in-memory per pod (`3 × 500 = 1,500 req/s` aggregate); global per-IP enforcement requires moving bucket state to Redis.
  2. **DB Connection Pool (`HikariCP`) & Ephemeral Ports:** Under extreme burst load, PostgreSQL connection limits and OS ephemeral ports/file descriptors saturate before CPU — mitigated by Token Bucket HTTP `429` shedding and HikariCP pooling.
  3. **WebSocket STOMP & Schedulers across Replicas:** Cross-pod STOMP broadcasts require RabbitMQ/Redis Pub/Sub, and multi-pod schedulers need ShedLock / DB advisory locks.

### Load Test & Simulation Results
- **20,000-User Flash Surge Benchmark (500 concurrent threads, 250 seats):**
  - **Throughput:** `83,682 req/s` (`20,000` requests in `239 ms`)
  - **Avg Lock Latency:** `14.2 ms`
  - **Jain's Fairness Index:** `0.948` | **Exam-Urgent Win Rate:** `97.4%` (`163` priority seats)
  - **Double-Bookings:** `0` (`250 / 250` allocated)
  - **Rejections:** `17,200` Capacity Exhausted · `1,600` Concurrency Collisions · `1,200` Exam Buffer/Quotas
- **72-Hour Simulation (`MODEL`):** Under `T2000` overload, `FAIR` lifts `EXAM_URGENT` (`13.16% → 14.78%`) and cuts `BOT %` by `15.8×` (`2.22% → 0.14%`).
