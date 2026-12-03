# EduGlobin 72-Hour Simulation — Endpoint & Audit Coverage Report

## 1. Backend Endpoint Verification

| Spec Endpoint | Backend Status | Actual Path / Notes |
|---|---|---|
| `POST /api/v1/resources/lock` | **EXISTS** | `BookingController.java` |
| `POST /api/v1/bookings/checkout` | **EXISTS** | `BookingController.java` |
| `POST /api/v1/partner/checkin/confirm` | **EXISTS** | `PartnerBookingController.java` |
| `POST /api/v1/bookings/{id}/vacate-self` | **EXISTS** | `BookingController.java` |
| `POST /api/v1/queue/join` | **EXISTS** | `SeatQueueController.java` |
| `POST /api/v1/queue/{entryId}/claim` | **EXISTS** | `SeatQueueController.java` |
| `GET /api/v1/students/me/queue-status` | **EXISTS** | `SeatQueueController.java` |
| `POST /api/v1/bookings/{id}/temp-out` | **MISSING (Path Mismatch)** | Backend exposes `POST /api/v1/bookings/{id}/temporary-out` (`k6_replay.js` adapts to `/temporary-out`). |
| `POST /api/v1/bookings/{id}/temp-out/return` | **MISSING (Path Mismatch / Gated)** | Backend exposes `POST /api/v1/bookings/{id}/return-back` (gated; requires library 4-digit validation via `POST /api/v1/partner/libraries/{libraryId}/verify-step-in`). |
| `POST /api/v1/bookings/{id}/reduce-time` | **EXISTS** | `BookingController.java` |
| `POST /api/v1/partner/walkin` | **EXISTS** | `WalkInController.java` (plus `/partner/walkin/assign` in `WalkInAssignmentController.java`). |
| `POST /api/v1/surge/simulate` | **EXISTS** | `FairnessAnalyticsController.java` |
| `ADMIN_PUSH` (admin push student to front of queue) | **MISSING** | No `/api/v1/admin/queue/push` endpoint exists. Modeled in Layer A (`ADMIN_PUSH`); partner/owner priority boost exists at `POST /api/v1/partner/libraries/{libraryId}/queue/{queueId}/priority`. |

## 2. Audit Coverage Matrix

| Event | Expected DB / Audit Trail | Status | Notes |
|---|---|---|---|
| `BOOKED` | `bookings` row (`status = BOOKED`) | `OK` | Verified in `BookingService.checkout` |
| `CHECKIN` | `checkin_scan_logs` + `bookings.checked_in_at` | `OK` | Logged by `CheckInService` |
| `VACATE` | `audit_logs` (`BOOKING_COMPLETED` / `VACATE_SELF`) | `OK` | Logged by `BookingService.vacateSelf` |
| `OWNER_RELEASE_TEMP_OUT` | `audit_logs` (`SEAT_RELEASED_TEMP_OUT_EXCEEDED` / `ADMIN_FORCE_RELEASE_AWAY`) | `OK` | Logged on force release |
| `NOSHOW_RELEASED` | `audit_logs` (`NOSHOW_RELEASED`) | `GAP` | Reclaimed by scheduler; verify `audit_logs` row per auto-release in `SessionMonitoringJob` |
| `WALKIN` | `bookings` (`booking_source = 'WALK_IN'`) | `OK` | Logged by `WalkInService` / `WalkInAssignmentService` |
| `CRM_ENTRY` | `student_crm_records` / `audit_logs` (`STUDENT_KYC_CREATED`) | `OK` | Logged for walk-in KYC |
| `ADMIN_PUSH` | `audit_logs` (`actor, student, reason, rank_before`) | `MISSING_FEATURE` | No admin queue-push endpoint exists yet |
| `QUEUE_JOIN / OFFER / ACCEPT` | `seat_queue_entries` + `audit_logs` | `GAP` | `seat_queue_entries` persisted; not all state transitions write an `audit_logs` row |
| `TEMP_OUT` | `temporary_out_events` / `audit_logs` (`TEMPORARY_OUT`) | `OK` | Logged by `BookingService.markTemporaryOut` |
| `OVERSTAY` | `audit_logs` (`OVERSTAY_DETECTED`) | `OK` | Logged by `OverstayDetectionJob` |
