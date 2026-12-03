package com.eduglobin.admin;

import com.eduglobin.booking.FairnessAnalyticsService;
import com.eduglobin.booking.ResourceLockService;
import com.eduglobin.common.ApiResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/admin/monitoring")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminMonitoringController {

    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final ResourceLockService resourceLockService;
    private final JobHeartbeatRegistry heartbeatRegistry;
    private final FairnessAnalyticsService fairnessAnalyticsService;

    public AdminMonitoringController(NamedParameterJdbcTemplate jdbcTemplate,
                                     ResourceLockService resourceLockService,
                                     JobHeartbeatRegistry heartbeatRegistry,
                                     FairnessAnalyticsService fairnessAnalyticsService) {
        this.jdbcTemplate = jdbcTemplate;
        this.resourceLockService = resourceLockService;
        this.heartbeatRegistry = heartbeatRegistry;
        this.fairnessAnalyticsService = fairnessAnalyticsService;
    }

    /**
     * GET /api/v1/admin/monitoring/summary
     * Unified Super Admin Monitoring Command Center payload covering:
     * 1) Live Occupancy & Overstay/No-Show counts + 3-Day Horizon Heatmap
     * 2) Live Overstays, Extended Away & No-Show Violations Feed
     * 3) Global Waiting Queue & SLA Telemetry
     * 4) Fairness, Surge & Anti-Hoarding Leaderboard
     * 5) Security & Check-In Scan Anomalies
     */
    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMonitoringSummary() {
        Map<String, Object> summary = new LinkedHashMap<>();

        // 1. Live Occupancy Breakdown
        Map<String, Object> occupancy = new LinkedHashMap<>();
        occupancy.put("totalSeats", count("SELECT COUNT(*) FROM seat_desks"));
        occupancy.put("checkedInNow", count("SELECT COUNT(*) FROM bookings WHERE status = 'IN_USE'"));
        occupancy.put("temporarilyAway", count("SELECT COUNT(*) FROM bookings WHERE status = 'IN_USE' AND COALESCE(is_temporarily_out, FALSE) = TRUE"));
        occupancy.put("overstayCount", count("SELECT COUNT(*) FROM bookings WHERE status = 'IN_USE' AND valid_until < NOW()"));
        occupancy.put("bookedActiveWindow", count("SELECT COUNT(*) FROM bookings WHERE status = 'BOOKED' AND valid_from <= NOW() AND valid_until > NOW()"));
        occupancy.put("upcomingNext3Days", count("SELECT COUNT(*) FROM bookings WHERE status = 'BOOKED' AND valid_from > NOW()"));
        occupancy.put("noShowCount", count(
                "SELECT COUNT(*) FROM bookings WHERE status = 'BOOKED' AND checked_in_at IS NULL " +
                "AND valid_from < NOW() - INTERVAL '15 minutes' AND valid_until > NOW()"));
        summary.put("liveOccupancy", occupancy);

        // 2. 3-Day Horizon Occupancy Heatmap (IST day x 4 time bands)
        summary.put("horizonHeatmap", buildHorizonHeatmap());

        // 3. Live Overstays, Extended Away (>30m) & Active No-Shows Feed
        String alertsSql = """
            SELECT
                b.id, b.booking_reference, b.status, b.valid_from, b.valid_until,
                b.is_temporarily_out, b.stepped_out_at, b.stepped_out_reason,
                b.checked_in_at, sd.seat_code, l.id AS library_id, l.name AS library_name,
                COALESCE(NULLIF(p.full_name, ''), NULLIF(slp.full_name, ''), 'Student') AS student_name,
                COALESCE(NULLIF(p.phone, ''), NULLIF(slp.phone_number, ''), '-') AS phone,
                CASE
                    WHEN b.status = 'IN_USE' AND b.valid_until < NOW() THEN 'OVERSTAY'
                    WHEN b.status = 'IN_USE' AND COALESCE(b.is_temporarily_out, FALSE) = TRUE THEN 'AWAY'
                    ELSE 'NO_SHOW'
                END AS alert_type,
                CASE
                    WHEN b.status = 'IN_USE' AND b.valid_until < NOW()
                        THEN GREATEST(0, EXTRACT(EPOCH FROM (NOW() - b.valid_until)) / 60)::INT
                    WHEN b.status = 'IN_USE' AND b.stepped_out_at IS NOT NULL
                        THEN GREATEST(0, EXTRACT(EPOCH FROM (NOW() - b.stepped_out_at)) / 60)::INT
                    ELSE GREATEST(0, EXTRACT(EPOCH FROM (NOW() - b.valid_from)) / 60)::INT
                END AS elapsed_minutes
            FROM bookings b
            JOIN libraries l ON b.library_id = l.id
            LEFT JOIN seat_desks sd ON b.seat_id = sd.id
            LEFT JOIN profiles p ON b.student_id = p.id
            LEFT JOIN student_library_profiles slp ON b.student_id = slp.student_id AND b.library_id = slp.library_id
            WHERE (b.status = 'IN_USE' AND b.valid_until < NOW())
               OR (b.status = 'IN_USE' AND COALESCE(b.is_temporarily_out, FALSE) = TRUE)
               OR (b.status = 'BOOKED' AND b.checked_in_at IS NULL AND b.valid_from < NOW() - INTERVAL '15 minutes' AND b.valid_until > NOW())
            ORDER BY alert_type ASC, elapsed_minutes DESC
            LIMIT 40
            """;
        List<Map<String, Object>> liveAlerts = jdbcTemplate.queryForList(alertsSql, new MapSqlParameterSource());
        summary.put("liveAlerts", liveAlerts);

        // 4. Global Waiting Queue & SLA Telemetry
        Map<String, Object> queueTel = new LinkedHashMap<>();
        queueTel.put("waitingNow", count("SELECT COUNT(*) FROM seat_queue_entries WHERE status = 'WAITING'"));
        queueTel.put("offeredNow", count("SELECT COUNT(*) FROM seat_queue_entries WHERE status = 'OFFERED'"));
        int claimed7d = count("SELECT COUNT(*) FROM seat_queue_entries WHERE status = 'CLAIMED' AND created_at >= NOW() - INTERVAL '7 days'");
        int expired7d = count("SELECT COUNT(*) FROM seat_queue_entries WHERE status = 'EXPIRED' AND created_at >= NOW() - INTERVAL '7 days'");
        int cancelled7d = count("SELECT COUNT(*) FROM seat_queue_entries WHERE status = 'CANCELLED' AND created_at >= NOW() - INTERVAL '7 days'");
        int totalResolved = claimed7d + expired7d;
        double conversionRate = totalResolved > 0 ? Math.round((claimed7d * 1000.0) / totalResolved) / 10.0 : 100.0;
        queueTel.put("claimed7d", claimed7d);
        queueTel.put("expired7d", expired7d);
        queueTel.put("cancelled7d", cancelled7d);
        queueTel.put("offerConversionPct", conversionRate);

        String activeQueueSql = """
            SELECT sq.id, sq.library_id, l.name AS library_name, sq.seat_preference,
                   sq.requested_duration_minutes, COALESCE(sq.owner_priority_boost, 0) AS owner_priority_boost,
                   sq.status, sq.created_at, sd.seat_code AS offered_seat_code,
                   COALESCE(NULLIF(p.full_name, ''), NULLIF(slp.full_name, ''), 'Student') AS student_name,
                   slp.institute_id_number AS college_id_number
            FROM seat_queue_entries sq
            JOIN libraries l ON sq.library_id = l.id
            LEFT JOIN profiles p ON sq.student_id = p.id
            LEFT JOIN student_library_profiles slp ON sq.student_id = slp.student_id AND sq.library_id = slp.library_id
            LEFT JOIN seat_desks sd ON sq.offered_seat_id = sd.id
            WHERE sq.status IN ('WAITING', 'OFFERED')
            ORDER BY COALESCE(sq.owner_priority_boost, 0) DESC, sq.created_at ASC
            LIMIT 50
            """;
        queueTel.put("activeEntries", jdbcTemplate.queryForList(activeQueueSql, new MapSqlParameterSource()));
        summary.put("queueTelemetry", queueTel);

        String tempOutSql = """
            SELECT b.id, b.booking_reference, b.library_id, l.name AS library_name,
                   sd.seat_code, b.stepped_out_at, b.stepped_out_reason, b.max_away_minutes,
                   b.checked_in_at, b.created_at AS booked_at,
                   COALESCE(NULLIF(p.full_name, ''), NULLIF(slp.full_name, ''), 'Student') AS student_name,
                   slp.institute_id_number AS college_id_number
            FROM bookings b
            JOIN libraries l ON b.library_id = l.id
            LEFT JOIN seat_desks sd ON b.seat_id = sd.id
            LEFT JOIN profiles p ON b.student_id = p.id
            LEFT JOIN student_library_profiles slp ON b.student_id = slp.student_id AND b.library_id = slp.library_id
            WHERE b.status = 'IN_USE' AND COALESCE(b.is_temporarily_out, FALSE) = TRUE
            ORDER BY b.stepped_out_at ASC
            LIMIT 50
            """;
        summary.put("temporaryOutList", jdbcTemplate.queryForList(tempOutSql, new MapSqlParameterSource()));

        // 5. Fairness, Surge & Anti-Hoarding Leaderboard (7-day window)
        Map<String, Object> fairness = new LinkedHashMap<>();
        try {
            fairness.put("metrics", fairnessAnalyticsService.getFairnessMetrics(null));
            fairness.put("rejections", fairnessAnalyticsService.getRejectionAnalysis(null));
        } catch (Exception e) {
            fairness.put("metrics", Map.of());
            fairness.put("rejections", Map.of());
        }
        String hoardingSql = """
            SELECT
                b.student_id,
                COALESCE(NULLIF(p.full_name, ''), 'Student') AS student_name,
                COUNT(*) AS total_bookings_7d,
                COALESCE(SUM(EXTRACT(EPOCH FROM (b.valid_until - b.valid_from)) / 60), 0)::INT AS booked_minutes_7d,
                COUNT(*) FILTER (WHERE b.status = 'CANCELLED') AS cancelled_7d,
                COUNT(*) FILTER (WHERE b.status = 'BOOKED' AND b.checked_in_at IS NULL AND b.valid_until < NOW()) AS no_shows_7d
            FROM bookings b
            LEFT JOIN profiles p ON b.student_id = p.id
            WHERE b.created_at >= NOW() - INTERVAL '7 days'
            GROUP BY b.student_id, p.full_name
            HAVING COUNT(*) >= 1
            ORDER BY no_shows_7d DESC, cancelled_7d DESC, booked_minutes_7d DESC
            LIMIT 15
            """;
        fairness.put("antiHoardingLeaderboard", jdbcTemplate.queryForList(hoardingSql, new MapSqlParameterSource()));
        summary.put("fairnessAndAntiHoarding", fairness);

        // 6. Security & Scan Anomalies (Last 24h & 7d)
        Map<String, Object> security = new LinkedHashMap<>();
        security.put("successfulScans24h", count("SELECT COUNT(*) FROM checkin_scan_logs WHERE scan_result = 'SUCCESS' AND scanned_at >= NOW() - INTERVAL '24 hours'"));
        security.put("invalidSignature24h", count("SELECT COUNT(*) FROM checkin_scan_logs WHERE scan_result = 'INVALID_SIGNATURE' AND scanned_at >= NOW() - INTERVAL '24 hours'"));
        security.put("expiredScans24h", count("SELECT COUNT(*) FROM checkin_scan_logs WHERE scan_result = 'EXPIRED' AND scanned_at >= NOW() - INTERVAL '24 hours'"));
        security.put("alreadyUsedScans24h", count("SELECT COUNT(*) FROM checkin_scan_logs WHERE scan_result = 'ALREADY_USED' AND scanned_at >= NOW() - INTERVAL '24 hours'"));
        security.put("earlyCheckinBlocked24h", count("SELECT COUNT(*) FROM audit_logs WHERE action = 'EARLY_CHECKIN_BLOCKED' AND created_at >= NOW() - INTERVAL '24 hours'"));
        security.put("forceReleases7d", count("SELECT COUNT(*) FROM audit_logs WHERE action = 'ADMIN_FORCE_RELEASE_AWAY' AND created_at >= NOW() - INTERVAL '7 days'"));
        summary.put("securitySummary", security);

        return ResponseEntity.ok(ApiResponse.success(summary));
    }

    /**
     * GET /api/v1/admin/monitoring/audit-logs
     * Searchable unified feed from audit_logs & checkin_scan_logs.
     */
    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAuditLogs(
            @RequestParam(required = false) UUID libraryId,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "60") int limit) {

        int safeLimit = Math.min(Math.max(limit, 10), 200);
        MapSqlParameterSource params = new MapSqlParameterSource("limit", safeLimit);

        StringBuilder sql = new StringBuilder("""
            SELECT * FROM (
                SELECT
                    al.id::text AS event_id,
                    'AUDIT' AS source,
                    al.actor_role,
                    al.action,
                    al.entity_type,
                    al.entity_id::text AS entity_id,
                    COALESCE(NULLIF(p.full_name, ''), al.actor_role) AS actor_name,
                    b.booking_reference,
                    b.library_id,
                    l.name AS library_name,
                    b.created_at AS booked_at,
                    b.checked_in_at,
                    b.actual_vacated_at,
                    COALESCE(b.is_temporarily_out, FALSE) AS is_temporarily_out,
                    b.stepped_out_at,
                    al.after_value::text AS detail,
                    al.created_at AS event_at
                FROM audit_logs al
                LEFT JOIN profiles p ON al.actor_id = p.id
                LEFT JOIN bookings b ON al.entity_id = b.id
                LEFT JOIN libraries l ON b.library_id = l.id

                UNION ALL

                SELECT
                    csl.id::text AS event_id,
                    'SCAN' AS source,
                    'GATE_SCANNER' AS actor_role,
                    csl.scan_result AS action,
                    'BOOKINGS' AS entity_type,
                    csl.booking_id::text AS entity_id,
                    COALESCE(NULLIF(p.full_name, ''), 'Desk Staff') AS actor_name,
                    b.booking_reference,
                    b.library_id,
                    l.name AS library_name,
                    b.created_at AS booked_at,
                    b.checked_in_at,
                    b.actual_vacated_at,
                    COALESCE(b.is_temporarily_out, FALSE) AS is_temporarily_out,
                    b.stepped_out_at,
                    jsonb_build_object('method', COALESCE(csl.confirmation_method, 'QR_SCAN'))::text AS detail,
                    csl.scanned_at AS event_at
                FROM checkin_scan_logs csl
                LEFT JOIN profiles p ON csl.scanned_by_id = p.id
                LEFT JOIN bookings b ON csl.booking_id = b.id
                LEFT JOIN libraries l ON b.library_id = l.id
            ) combined
            WHERE 1=1
            """);

        if (libraryId != null) {
            sql.append(" AND library_id = :libraryId");
            params.addValue("libraryId", libraryId);
        }
        if (action != null && !action.isBlank() && !"ALL".equalsIgnoreCase(action)) {
            sql.append(" AND UPPER(action) = :action");
            params.addValue("action", action.trim().toUpperCase());
        }
        if (search != null && !search.isBlank()) {
            sql.append(" AND (LOWER(COALESCE(booking_reference, '')) LIKE :q OR LOWER(COALESCE(actor_name, '')) LIKE :q OR LOWER(COALESCE(action, '')) LIKE :q OR LOWER(COALESCE(library_name, '')) LIKE :q)");
            params.addValue("q", "%" + search.trim().toLowerCase() + "%");
        }

        sql.append(" ORDER BY event_at DESC LIMIT :limit");

        List<Map<String, Object>> logs = jdbcTemplate.queryForList(sql.toString(), params);
        return ResponseEntity.ok(ApiResponse.success(logs));
    }

    /**
     * GET /api/v1/admin/monitoring/libraries/{libraryId}/drilldown
     * Detailed operational snapshot for a specific library.
     */
    @GetMapping("/libraries/{libraryId}/drilldown")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getLibraryDrilldown(@PathVariable UUID libraryId) {
        Map<String, Object> res = new LinkedHashMap<>();

        String bookingsSql = """
            SELECT b.id, b.booking_reference, b.status, b.created_at AS booked_at,
                   b.valid_from, b.valid_until, b.checked_in_at, b.actual_vacated_at,
                   COALESCE(b.is_temporarily_out, FALSE) AS is_temporarily_out,
                   b.stepped_out_at, b.stepped_out_reason, b.max_away_minutes, sd.seat_code,
                   COALESCE(NULLIF(p.full_name, ''), NULLIF(slp.full_name, ''), 'Student') AS student_name,
                   slp.institute_id_number AS college_id_number
            FROM bookings b
            LEFT JOIN seat_desks sd ON b.seat_id = sd.id
            LEFT JOIN profiles p ON b.student_id = p.id
            LEFT JOIN student_library_profiles slp ON b.student_id = slp.student_id AND b.library_id = slp.library_id
            WHERE b.library_id = :libId
              AND (
                (b.status IN ('IN_USE', 'BOOKED') AND b.valid_until >= NOW() - INTERVAL '2 hours')
                OR (b.status = 'COMPLETED' AND b.actual_vacated_at >= NOW() - INTERVAL '12 hours')
              )
            ORDER BY b.valid_from DESC
            LIMIT 40
            """;
        res.put("activeAndUpcomingBookings", jdbcTemplate.queryForList(bookingsSql, new MapSqlParameterSource("libId", libraryId)));

        String scansSql = """
            SELECT csl.id, csl.scan_result, csl.confirmation_method, csl.scanned_at,
                   b.booking_reference, sd.seat_code,
                   COALESCE(NULLIF(p.full_name, ''), 'Staff') AS scanned_by_name
            FROM checkin_scan_logs csl
            JOIN bookings b ON csl.booking_id = b.id
            LEFT JOIN seat_desks sd ON b.seat_id = sd.id
            LEFT JOIN profiles p ON csl.scanned_by_id = p.id
            WHERE b.library_id = :libId
            ORDER BY csl.scanned_at DESC
            LIMIT 20
            """;
        res.put("recentScans", jdbcTemplate.queryForList(scansSql, new MapSqlParameterSource("libId", libraryId)));

        String staffSql = """
            SELECT id, full_name, role, account_status, created_at
            FROM profiles
            WHERE assigned_library_id = :libId
            ORDER BY created_at DESC
            """;
        res.put("assignedStaff", jdbcTemplate.queryForList(staffSql, new MapSqlParameterSource("libId", libraryId)));

        res.put("verifiedStudentsCount", jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM student_library_profiles WHERE library_id = :libId",
                new MapSqlParameterSource("libId", libraryId),
                Integer.class));

        return ResponseEntity.ok(ApiResponse.success(res));
    }

    /**
     * GET /api/v1/admin/monitoring/system-health
     * DB latency, Redis/Lock diagnostics, scheduler job heartbeats, and JVM memory/uptime.
     */
    @GetMapping("/system-health")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getSystemHealth() {
        Map<String, Object> health = new LinkedHashMap<>();

        boolean dbUp = false;
        long dbLatencyMs = -1;
        try {
            long start = System.currentTimeMillis();
            Integer one = jdbcTemplate.queryForObject("SELECT 1", new MapSqlParameterSource(), Integer.class);
            dbLatencyMs = System.currentTimeMillis() - start;
            dbUp = (one != null && one == 1);
        } catch (Exception e) {
            health.put("dbError", e.getMessage());
        }

        health.put("dbUp", dbUp);
        health.put("dbLatencyMs", dbLatencyMs);
        health.put("locks", resourceLockService.getLockDiagnostics());
        health.put("scheduledJobs", heartbeatRegistry.getSnapshot());

        Runtime rt = Runtime.getRuntime();
        long usedMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
        long maxMb = rt.maxMemory() / (1024 * 1024);
        health.put("jvmMemoryUsedMb", usedMb);
        health.put("jvmMemoryMaxMb", maxMb);
        health.put("uptimeSeconds", ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        health.put("serverTimeUtc", Instant.now().toString());

        return ResponseEntity.ok(ApiResponse.success(health));
    }

    /**
     * GET /api/v1/admin/monitoring/export.csv
     * Cross-library utilization, violations, and queue SLA CSV export.
     */
    @GetMapping(value = "/export.csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportCsv() {
        String sql = """
            SELECT
                l.id, l.name, l.city, COALESCE(l.library_category, 'PRIVATE') AS category,
                l.approval_status, l.is_published,
                COUNT(sd.id) AS total_seats,
                COALESCE((SELECT COUNT(*) FROM bookings b WHERE b.library_id = l.id AND b.status = 'IN_USE'), 0) AS checked_in_now,
                COALESCE((SELECT COUNT(*) FROM bookings b WHERE b.library_id = l.id AND b.status = 'BOOKED' AND b.valid_from > NOW()), 0) AS upcoming_3d,
                COALESCE((SELECT COUNT(*) FROM bookings b WHERE b.library_id = l.id AND b.status = 'IN_USE' AND b.valid_until < NOW()), 0) AS overstay_now,
                COALESCE((SELECT COUNT(*) FROM bookings b WHERE b.library_id = l.id AND b.status = 'BOOKED' AND b.checked_in_at IS NULL AND b.valid_from < NOW() - INTERVAL '15 minutes' AND b.valid_until > NOW()), 0) AS no_shows_now,
                COALESCE((SELECT COUNT(*) FROM seat_queue_entries sq WHERE sq.library_id = l.id AND sq.status IN ('WAITING', 'OFFERED')), 0) AS queue_waiting,
                COALESCE((SELECT COUNT(*) FROM complaint_tickets ct WHERE ct.library_id = l.id AND ct.status != 'RESOLVED'), 0) AS open_complaints,
                COALESCE((SELECT COUNT(*) FROM student_library_profiles slp WHERE slp.library_id = l.id), 0) AS verified_students
            FROM libraries l
            LEFT JOIN seat_desks sd ON sd.library_id = l.id
            GROUP BY l.id
            ORDER BY l.name
            """;

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, new MapSqlParameterSource());
        StringBuilder csv = new StringBuilder();
        csv.append("Library ID,Library Name,City,Category,Approval Status,Published,Total Seats,Checked-In Now,Upcoming (3D),Overstay Now,No-Show Now,Waiting Queue,Open Complaints,Verified Students\n");
        for (Map<String, Object> r : rows) {
            csv.append(escapeCsv(r.get("id"))).append(',')
               .append(escapeCsv(r.get("name"))).append(',')
               .append(escapeCsv(r.get("city"))).append(',')
               .append(escapeCsv(r.get("category"))).append(',')
               .append(escapeCsv(r.get("approval_status"))).append(',')
               .append(escapeCsv(r.get("is_published"))).append(',')
               .append(escapeCsv(r.get("total_seats"))).append(',')
               .append(escapeCsv(r.get("checked_in_now"))).append(',')
               .append(escapeCsv(r.get("upcoming_3d"))).append(',')
               .append(escapeCsv(r.get("overstay_now"))).append(',')
               .append(escapeCsv(r.get("no_shows_now"))).append(',')
               .append(escapeCsv(r.get("queue_waiting"))).append(',')
               .append(escapeCsv(r.get("open_complaints"))).append(',')
               .append(escapeCsv(r.get("verified_students"))).append('\n');
        }

        byte[] bytes = csv.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"eduglobin-admin-monitoring.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(bytes);
    }

    private List<Map<String, Object>> buildHorizonHeatmap() {
        ZoneId ist = ZoneId.of("Asia/Kolkata");
        LocalDate today = LocalDate.now(ist);
        Instant start = today.atStartOfDay(ist).toInstant();
        Instant end = today.plusDays(4).atStartOfDay(ist).toInstant();

        String sql = """
            SELECT valid_from, valid_until
            FROM bookings
            WHERE status IN ('BOOKED', 'IN_USE')
              AND valid_until > :start
              AND valid_from < :end
            """;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, new MapSqlParameterSource()
                .addValue("start", Timestamp.from(start))
                .addValue("end", Timestamp.from(end)));

        int[][] grid = new int[4][4];
        String[] bandLabels = {"12 AM–6 AM", "6 AM–12 PM", "12 PM–6 PM", "6 PM–12 AM"};
        int[][] bandHours = {{0, 6}, {6, 12}, {12, 18}, {18, 24}};

        for (int d = 0; d < 4; d++) {
            LocalDate day = today.plusDays(d);
            for (int b = 0; b < 4; b++) {
                Instant winStart = day.atTime(bandHours[b][0], 0).atZone(ist).toInstant();
                Instant winEnd = (bandHours[b][1] == 24)
                        ? day.plusDays(1).atStartOfDay(ist).toInstant()
                        : day.atTime(bandHours[b][1], 0).atZone(ist).toInstant();
                int cnt = 0;
                for (Map<String, Object> r : rows) {
                    Timestamp vf = (Timestamp) r.get("valid_from");
                    Timestamp vu = (Timestamp) r.get("valid_until");
                    if (vf != null && vu != null && vf.toInstant().isBefore(winEnd) && vu.toInstant().isAfter(winStart)) {
                        cnt++;
                    }
                }
                grid[d][b] = cnt;
            }
        }

        List<Map<String, Object>> out = new ArrayList<>();
        for (int d = 0; d < 4; d++) {
            LocalDate day = today.plusDays(d);
            Map<String, Object> dayRow = new LinkedHashMap<>();
            dayRow.put("dayOffset", d);
            dayRow.put("date", day.toString());
            dayRow.put("label", d == 0 ? "Today" : (d == 1 ? "Tomorrow" : day.getDayOfWeek().name().substring(0, 3) + " " + day.getDayOfMonth()));
            List<Map<String, Object>> slots = new ArrayList<>();
            for (int b = 0; b < 4; b++) {
                slots.add(Map.of("band", bandLabels[b], "count", grid[d][b]));
            }
            dayRow.put("slots", slots);
            out.add(dayRow);
        }
        return out;
    }

    private int count(String sql) {
        try {
            Integer v = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource(), Integer.class);
            return v != null ? v : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    private String escapeCsv(Object v) {
        if (v == null) return "";
        String s = v.toString().replace("\"", "\"\"");
        if (s.contains(",") || s.contains("\"") || s.contains("\n")) {
            return "\"" + s + "\"";
        }
        return s;
    }
}
