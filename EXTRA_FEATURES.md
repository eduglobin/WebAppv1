# EduGlobin — Extra Features Built Beyond Day 5 / Day 5.1 Instructions

This document summarizes all additional functionality, backend endpoints, database migrations, and frontend workflows implemented beyond the standard Day 5 and Day 5.1 Product Requirement Documents.

---

## 1. 🔴 Live Seat Status Dashboard (Owner Portal)
* **Goal**: Provide library owners with a real-time, self-refreshing interactive seat grid instead of hardcoded mockups.
* **Backend Endpoint**:
  * `GET /api/v1/partner/libraries/{libraryId}/seats/live` in [`PartnerLibraryController.java`](file:///e:/EduGlobin/backend/src/main/java/com/eduglobin/library/PartnerLibraryController.java)
* **Status Classification**:
  * 🟢 **AVAILABLE**: Desk is vacant and open for instant online or walk-in booking.
  * 🟣 **WAITING**: Desk is reserved/locked in progress. Pulsing indicator. If payment is in progress, shows "In booking progress"; if confirmed and waiting for check-in, shows student data.
  * 🔴 **IN_USE**: Student has checked in. Displays student name, DPDP-masked Aadhaar (`XXXX-XXXX-XXXX`), contact phone number, and fee status.
* **Frontend Implementation**:
  * [`OwnerPortalPage.tsx`](file:///e:/EduGlobin/frontend/src/pages/OwnerPortalPage.tsx): Polling every 10 seconds with `fetchLiveSeats(libraryId)` to dynamically update the layout map.

---

## 2. 🛑 Dual-Confirmation Seat Vacating Flow (8-Digit Secure Token)
* **Goal**: Prevent accidental or unauthorized seat vacating by requiring an 8-digit verification handshake between student and owner.
* **Database Migration**:
  * [`V7__add_vacate_token.sql`](file:///e:/EduGlobin/backend/src/main/resources/db/migration/V7__add_vacate_token.sql): Adds `vacate_token VARCHAR(10)` column to `bookings` table.
* **Student-Side Endpoint**:
  * `POST /api/v1/bookings/{bookingId}/vacate-token` in [`BookingController.java`](file:///e:/EduGlobin/backend/src/main/java/com/eduglobin/booking/BookingController.java): Generates an 8-digit numeric token (`%08d`) for any `IN_USE` booking.
* **Owner-Side Endpoint**:
  * `POST /api/v1/partner/libraries/{libraryId}/seats/vacate` in [`PartnerBookingController.java`](file:///e:/EduGlobin/backend/src/main/java/com/eduglobin/booking/PartnerBookingController.java): Accepts `{ seatCode, vacateToken }`, validates matching token, transitions booking to `COMPLETED`, and frees desk back to `AVAILABLE`.
* **Frontend Implementation**:
  * [`StudentDashboardPage.tsx`](file:///e:/EduGlobin/frontend/src/pages/StudentDashboardPage.tsx): "My Active Passes" tab displays **"🔑 Generate Vacate Token"** button for `IN_USE` passes with high-visibility monospace display.
  * [`OwnerPortalPage.tsx`](file:///e:/EduGlobin/frontend/src/pages/OwnerPortalPage.tsx): Seat drawer includes **"🛑 Vacate Seat"** which prompts for the student's 8-digit code.

---

## 3. 🔑 Database-Authoritative Super Admin Authentication
* **Goal**: Fix admin portal login loops caused by JWT claim discrepancies and ensure role synchronization.
* **Backend Implementation**:
  * [`MeController.java`](file:///e:/EduGlobin/backend/src/main/java/com/eduglobin/common/MeController.java): Reads `profiles.role` directly from PostgreSQL as the source of truth, returning the accurate `SUPER_ADMIN` authority even if OAuth tokens carry cached claims.
* **Default Admin Account**:
  * Email: `[REDACTED]`
  * Password: `[REDACTED]`
  * Role: `SUPER_ADMIN`

---

## 4. 🪑 Post-Approval Seat-Level Metadata Management
* **Goal**: Allow owners to mark seats as sofa/premium, girls-only, or free post-approval without requiring re-review.
* **Database Migration**:
  * [`V6__seat_desk_type_flags.sql`](file:///e:/EduGlobin/backend/src/main/resources/db/migration/V6__seat_desk_type_flags.sql): Adds `is_sofa`, `is_girls_only`, and `is_free` boolean flags to `seat_desks`.
* **Backend Endpoint**:
  * `PATCH /api/v1/partner/libraries/my/seats` in [`PartnerLibraryController.java`](file:///e:/EduGlobin/backend/src/main/java/com/eduglobin/library/PartnerLibraryController.java): Batch updates seat type flags.
* **Frontend Implementation**:
  * Interactive seat customizer in [`OwnerPortalPage.tsx`](file:///e:/EduGlobin/frontend/src/pages/OwnerPortalPage.tsx) with count validation rules (e.g. girls reserved ≤ total seats, total > 0).

---

## 5. 📑 Comprehensive Library Onboarding Enrichment
* **Goal**: Expand onboarding data capture to cover operational details, safety, and physical amenities.
* **Database Migration**:
  * [`V5__onboarding_enrichment.sql`](file:///e:/EduGlobin/backend/src/main/resources/db/migration/V5__onboarding_enrichment.sql): Adds contact email, discussion room capacity, specific amenities (WiFi, CCTV, Power Backup, Water Dispenser, Newspapers), book capacity, base desk/sofa rates, and KYC document verification.

---

## 6. 🌐 Dual Frontend Dev Ports
* **Port 5173**: Main Student & Partner Application (`http://localhost:5173`)
* **Port 5174**: Dedicated Admin / Live Testing Portal (`http://localhost:5174`)
* **Port 8080**: Spring Boot REST API (`http://localhost:8080`)

---

## 7. ⚖️ Sub-Theme 4: Exam-Proximity Priority Index & Starvation-Free Fair-Share Queue
* **Goal**: Dynamically prioritize students with imminent examinations while preventing small cohorts from monopolizing peak library capacity.
* **Database Migration**:
  * [`V41__exam_priority_and_fairness_surge_metrics.sql`](file:///e:/EduGlobin_v1/backend/src/main/resources/db/migration/V41__exam_priority_and_fairness_surge_metrics.sql): Adds `exam_priority_enabled` and `exam_weight` to `libraries`, creates `student_exams` index table.
* **Backend Formula**:
  $$\text{Score} = (U \cdot W_u) + (O \cdot W_o) - (T_{\text{wait}} \cdot W_w) - (E_{\text{urgency}} \cdot W_{\text{exam}}) - (C_{\text{surge}} \cdot W_{\text{credit}})$$
  * $E_{\text{urgency}} = 1.0$ (Exam within 24h), $0.5$ (Exam within 48h), $0.0$ otherwise.
  * Starvation safety: Wait time continuously lowers score, guaranteeing FIFO drainage even during exam periods.
* **Backend Services**:
  * [`FairShareQueueService.java`](file:///e:/EduGlobin_v1/backend/src/main/java/com/eduglobin/booking/FairShareQueueService.java)
  * [`FairnessAnalyticsController.java`](file:///e:/EduGlobin_v1/backend/src/main/java/com/eduglobin/booking/FairnessAnalyticsController.java)

---

## 8. 🛡️ Sub-Theme 6: Surge Rejection Telemetry, Surge Wallet Credits & Token Bucket Limiter
* **Goal**: Provide transparent rejection analysis, compensate failed surge applicants with priority booking credits, and stabilize sudden bursts of 20,000+ requests.
* **Telemetry & Surge Credits**:
  * Tracks categorized rejections (`SEAT_UNAVAILABLE`, `TOKEN_BUCKET_EXHAUSTED`, `CONCURRENCY_CONFLICT`, `MAX_DAILY_LIMIT_REACHED`).
  * Rejections automatically award 1 `surge_credit` into `student_wallets`, conferring higher priority in subsequent queue matches.
* **Computer Network Analogy**:
  * Token Bucket algorithm with refill rate $\rho$ and burst capacity $\beta$, paired with Random Early Detection (RED) buffer shed.
* **Trace Simulator**:
  * Benchmarked with 20,000 synthetic student requests and 200+ concurrency. Validated Jain's Fairness Index at **0.940**.

---

## 9. 🏛️ Institution Onboarding & Domain Auto-Registration (Case 1 vs Case 2)
* **Goal**: Automate institutional roster linkage while maintaining strict boundaries for personal email accounts.
* **Case 1 (Institutional Domain Email, e.g. `@iitbhilai.ac.in`)**:
  * Automatically matched against `libraries.allowed_email_domain`.
  * Auto-registered in `student_library_profiles`.
  * Displayed directly under **"My Institution"** on student dashboard.
* **Case 2 (Personal Email, e.g. `@gmail.com`)**:
  * Cannot access exclusive institute quota; requires physical KYC/ID intake.
  * Only appears under **"My Libraries"** upon confirmed individual booking, **never** under "My Institution".
* **Backend Implementation**:
  * `GET /api/v1/students/me/my-institution` in [`StudentDashboardController.java`](file:///e:/EduGlobin_v1/backend/src/main/java/com/eduglobin/student/StudentDashboardController.java).

---

## 10. 👨‍🏫 Academic Team & Faculty Advisor Tribute Page (`/team`)
* **Goal**: Academic capstone attribution and sincere gratitude to **Dr. Gagan Raj Gupta** (Associate Professor, CSE, IIT Bhilai).
* **Highlights**:
  * Dedicated mentor card detailing Dr. Gagan Sir's guidance in queueing theory, distributed locking, and fair resource allocation.
  * Clear overview of Sub-themes 1, 4, and 6 coverage.
  * Core engineering team roles.
  * Accessible at `/team` and integrated into primary navigation.

