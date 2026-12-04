# EduGlobin — Viva Speaker Notes & Expected Panel Q&A

**Live Frontend:** http://10.1.75.40:3505/  
**GitHub Repo:** https://github.com/eduglobin/WebAppv1  
**Demo Video:** https://youtube.com/shorts/BjsqmDYRLHQ?feature=share  
**Slide Deck:** `EDUGLOBIN_VIVA_PRESENTATION.pdf` (12 slides, 16:9 widescreen)

---

## Slide-by-Slide Speaker Script (8–10 Minutes)

1. **Slide 1 — Title & Team:** Introduce EduGlobin, IIT Bhilai CSE team (Hirannya Mhaisbadwe `12340950`, Aditya Jha `12340090`, Sanjani Kumari `12341890`, Amathul Azeez Sarah `12340210`), and mentor Dr. Gagan Raj Gupta.
2. **Slide 2 — Problem & Motivation:** Explain why naive FCFS breaks during exam-season morning rushes: bot/script hoarding, double-booking race conditions, blindness to exam urgency, and HikariCP DB pool collapse.
3. **Slide 3 — Full-Stack System Architecture:** Walk top-to-bottom:
   - **Client Tier:** React 19 / TypeScript / Vite (Student Portal + Round Hall `SvgCurvedSeatMap`, Owner ERP with Gate Scanner & 4-digit Step-In, Admin Monitoring & `/tracking` 72h Sim).
   - **Auth & Edge:** Supabase Auth (JWT), Spring Security 6 RBAC, Token Bucket Rate Limiter (`429` backpressure).
   - **Application Tier:** Spring Boot 3.4.3 on Java 21 Loom Virtual Threads (`BookingService`, `FlexibleSlotAvailabilityService`, `FairShareQueueService`, `ResourceLockService`, `CheckInService`, `WalkInAssignmentService`, `OverstayDetectionJob`, `SessionMonitoringJob`).
   - **Cache & Lock Tier:** Redis distributed locks (420s TTL) with automatic in-memory Caffeine fallback.
   - **Database Tier:** Supabase PostgreSQL 15 + PostGIS with Flyway `V1..V42`.
4. **Slide 4 — Database Schema & Locking:** Highlight `seat_desks (pos_x, pos_y)`, `bookings`, `seat_queue_entries`, `student_library_profiles`, `checkin_scan_logs`, and Redis `lock:{resourceId}:{slot}`.
5. **Slide 5 — Algorithm 1 (Atomic Seat Hold & Custom Slots):** Explain fixed shifts + custom hourly slots (`FlexibleSlotAvailabilityService`), 420s Redis hold token (`ResourceLockService`), QR + 4-digit Step-In (`CheckInService`), and auto-reversion on timeout.
6. **Slide 6 — Algorithm 2 (FairShare & Jain's Index):** Walk through Equations (1)–(3):
   - Jain's Fairness Index $J(\mathbf{x}) = (\sum x_i)^2 / (n \sum x_i^2)$ over demand-normalized satisfaction $x_i = \mathrm{granted}_i / \mathrm{dur\_req}_i$.
   - Smoothed attendance $A_i = (\mathrm{shown}_i + 2) / (\mathrm{booked}_i + 3)$ (Laplace smoothing prevents new-user cold-start penalty).
   - Why `FAIR` fixes `FAIR_PAPER`: $(1 - A_i)$ in `FAIR_PAPER` accidentally rewarded absentees; `FAIR` uses $+w_a A_i$ and subtracts $-w_u \cdot \mathrm{usage}_{7\mathrm{d}, i}$ to rotate habitual winners.
7. **Slide 7 — Algorithm 3 (Token Bucket Surge Limiter):** $r = 500$ tokens/s, $C = 2{,}000$ tokens, HTTP `429` shedding + exponential backoff + rejection telemetry.
8. **Slide 8 — Real-Time Portals & 2-Min Demo Mode:** Mention WebSocket STOMP (`/ws/seat-updates`, `<50ms`) and `/tracking` 72h simulation with `SCALE=2160` (runs 72 simulated hours in 2 minutes for live demo).
9. **Slide 9 — 20,000-User Stress Test:** `83,682 req/s` in `239 ms`, `0.948` Jain's Index, `97.4%` exam-urgent win rate, `0` double-bookings, `14.2 ms` avg lock latency.
10. **Slide 10 — 72h Simulation (MODEL):** Under `T2000` overload, `FAIR` improves `EXAM_URGENT` (`13.16% -> 14.78%`) and cuts `BOT %` by `15.8x` (`2.22% -> 0.14%`).
11. **Slide 11 — Hardware & CI/CD:** 10 vCPU / 10 GiB footprint, GitHub Actions + Docker Compose.
12. **Slide 12 — Limitations & Future Work:** Redis cluster token sync for multi-pod rate limiting, RFID/BLE hardware turnstiles, ML surge forecasting.

---

## Likely Viva Questions & Crisp Answers

1. **Q: How do you guarantee zero double-bookings when 500 threads click the same seat simultaneously?**  
   **A:** Two layers: (1) `ResourceLockService` acquires an atomic Redis lock (`TTL = 420s`, with Caffeine fallback) keyed by resource + time window; (2) `BookingService` commits inside an ACID PostgreSQL transaction checking interval overlap `[start, end)` in `bookings`. Only one thread succeeds; others get deterministic collision rejection.

2. **Q: What happens if Redis goes down during a surge?**  
   **A:** `ResourceLockService` gracefully falls back to an in-memory Caffeine cache for single-node lock leases while PostgreSQL ACID transactions remain the source of truth for committed bookings.

3. **Q: Why did you change $(1 - A_i)$ from `FAIR_PAPER` to $+w_a A_i - w_u \cdot \mathrm{usage}_{7\mathrm{d}}$?**  
   **A:** $(1 - A_i)$ gave higher priority to students with low attendance-to-booking ratios (chronic no-shows). Replacing it with $+w_a A_i$ rewards reliable students, while $-w_u \cdot \mathrm{usage}_{7\mathrm{d}}$ penalizes recent heavy usage so seats rotate fairly across the cohort.

4. **Q: Why use Laplace smoothing $(\mathrm{shown}+2)/(\mathrm{booked}+3)$ for attendance $A_i$?**  
   **A:** A brand-new student has `0/0` bookings. Laplace smoothing initializes their reliability at `2/3 = 0.67` instead of `0` or division-by-zero, avoiding cold-start starvation.

5. **Q: How does custom hourly slot booking work alongside fixed shifts?**  
   **A:** `FlexibleSlotAvailabilityService` computes interval overlaps against existing `bookings` and active `ResourceLockService` holds for any requested `[start, end)` window on a seat, allowing students to pick either preset shifts or custom hourly durations on the Round Hall SVG map.

6. **Q: How did you compress a 3-day (72-hour) simulation into a 2-minute live presentation demo?**  
   **A:** Both `sim/eduglobin_sim.py` and the `/tracking` live simulation support a time-scaling factor (`SCALE=2160`, since $72\text{ h} \times 3600 / 2160 = 120\text{ s}$), driving a `ScaledClock` so all 72 hours of arrivals, queues, check-ins, and Jain/Gini telemetry replay live in 2 minutes.
