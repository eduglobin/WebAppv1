package com.eduglobin.booking;

import com.eduglobin.admin.JobHeartbeatRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
public class SessionMonitoringJob {

    private static final Logger log = LoggerFactory.getLogger(SessionMonitoringJob.class);

    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final NotificationService notificationService;
    private final SeatStatusBroadcaster broadcaster;

    @Autowired(required = false)
    private JobHeartbeatRegistry heartbeatRegistry;

    public SessionMonitoringJob(NamedParameterJdbcTemplate jdbcTemplate,
                                NotificationService notificationService,
                                SeatStatusBroadcaster broadcaster) {
        this.jdbcTemplate = jdbcTemplate;
        this.notificationService = notificationService;
        this.broadcaster = broadcaster;
    }

    @Scheduled(fixedDelay = 60000)
    public void monitorSessions() {
        long startMs = System.currentTimeMillis();
        try {
            runMonitorSessions();
            if (heartbeatRegistry != null) {
                heartbeatRegistry.recordSuccess("SessionMonitoringJob", System.currentTimeMillis() - startMs);
            }
        } catch (Exception ex) {
            if (heartbeatRegistry != null) {
                heartbeatRegistry.recordFailure("SessionMonitoringJob", System.currentTimeMillis() - startMs, ex.getMessage());
            }
        }
    }

    private void runMonitorSessions() {
        Instant now = Instant.now();
        Timestamp nowTs = Timestamp.from(now);

        // ─────────────────────────────────────────────────────────────────
        // 1. 15-Minute Ending-Soon Reminder to Students
        // ─────────────────────────────────────────────────────────────────
        Instant fifteenMinsLater = now.plus(15, ChronoUnit.MINUTES);
        String endingSoonSql = """
            SELECT b.id, b.student_id, b.library_id, sd.seat_code, b.valid_until
            FROM bookings b
            JOIN seat_desks sd ON b.seat_id = sd.id
            WHERE b.status = 'IN_USE'
              AND b.valid_until > :now
              AND b.valid_until <= :fifteenMinsLater
              AND b.ending_soon_notified_at IS NULL
            """;

        List<Map<String, Object>> endingSoonList = jdbcTemplate.queryForList(endingSoonSql,
                new MapSqlParameterSource("now", nowTs).addValue("fifteenMinsLater", Timestamp.from(fifteenMinsLater)));

        for (Map<String, Object> b : endingSoonList) {
            UUID bookingId = (UUID) b.get("id");
            UUID studentId = (UUID) b.get("student_id");
            String seatCode = (String) b.get("seat_code");

            notificationService.push(studentId,
                    String.format("15-Min Reminder: Your session at seat %s ends in 15 minutes. Prepare to vacate or extend stay.", seatCode),
                    Map.of("action", "ENDING_SOON_REMINDER", "bookingId", bookingId, "seatCode", seatCode));

            jdbcTemplate.update("UPDATE bookings SET ending_soon_notified_at = :now WHERE id = :id",
                    new MapSqlParameterSource("now", nowTs).addValue("id", bookingId));

            log.info("[SessionMonitoring] Sent 15-min reminder for booking {} (Seat {})", bookingId, seatCode);
        }

        // ─────────────────────────────────────────────────────────────────
        // 2. Hour-Based Warning if Temporarily Out (>30 mins away)
        // ─────────────────────────────────────────────────────────────────
        Instant thirtyMinsAgo = now.minus(30, ChronoUnit.MINUTES);
        String awayWarningSql = """
            SELECT b.id, b.student_id, b.library_id, sd.seat_code, b.stepped_out_at, b.stepped_out_reason
            FROM bookings b
            JOIN seat_desks sd ON b.seat_id = sd.id
            WHERE b.status = 'IN_USE'
              AND b.is_temporarily_out = TRUE
              AND b.stepped_out_at <= :thirtyMinsAgo
              AND b.away_warning_notified_at IS NULL
            """;

        List<Map<String, Object>> awayWarningList = jdbcTemplate.queryForList(awayWarningSql,
                new MapSqlParameterSource("thirtyMinsAgo", Timestamp.from(thirtyMinsAgo)));

        for (Map<String, Object> b : awayWarningList) {
            UUID bookingId = (UUID) b.get("id");
            UUID studentId = (UUID) b.get("student_id");
            String seatCode = (String) b.get("seat_code");
            String reason = (String) b.get("stepped_out_reason");

            notificationService.push(studentId,
                    String.format("Away Warning: You have been away from seat %s for >30 minutes (%s). Please return to your seat to prevent cancellation.", seatCode, reason != null ? reason : "Break"),
                    Map.of("action", "AWAY_WARNING", "bookingId", bookingId, "seatCode", seatCode));

            jdbcTemplate.update("UPDATE bookings SET away_warning_notified_at = :now WHERE id = :id",
                    new MapSqlParameterSource("now", nowTs).addValue("id", bookingId));

            log.info("[SessionMonitoring] Sent away warning to student {} for booking {} (Seat {})", studentId, bookingId, seatCode);
        }

        // ─────────────────────────────────────────────────────────────────
        // 3. Auto-Vacate if Away Exceeds Max Allowed Minutes (e.g. 45-60m)
        // ─────────────────────────────────────────────────────────────────
        Instant fortyFiveMinsAgo = now.minus(45, ChronoUnit.MINUTES);
        String autoVacateAwaySql = """
            SELECT b.id, b.student_id, b.library_id, b.seat_id, sd.seat_code, l.owner_id
            FROM bookings b
            JOIN seat_desks sd ON b.seat_id = sd.id
            JOIN libraries l ON b.library_id = l.id
            WHERE b.status = 'IN_USE'
              AND b.is_temporarily_out = TRUE
              AND b.stepped_out_at <= :fortyFiveMinsAgo
            """;

        List<Map<String, Object>> autoVacateList = jdbcTemplate.queryForList(autoVacateAwaySql,
                new MapSqlParameterSource("fortyFiveMinsAgo", Timestamp.from(fortyFiveMinsAgo)));

        for (Map<String, Object> b : autoVacateList) {
            UUID bookingId = (UUID) b.get("id");
            UUID studentId = (UUID) b.get("student_id");
            UUID libraryId = (UUID) b.get("library_id");
            UUID seatId = (UUID) b.get("seat_id");
            UUID ownerId = (UUID) b.get("owner_id");
            String seatCode = (String) b.get("seat_code");

            jdbcTemplate.update("""
                UPDATE bookings
                SET status = 'COMPLETED',
                    actual_vacated_at = :now,
                    vacated_via = 'SYSTEM_EXCESSIVE_AWAY',
                    is_temporarily_out = FALSE
                WHERE id = :id
                """, new MapSqlParameterSource("now", nowTs).addValue("id", bookingId));

            jdbcTemplate.update("UPDATE seat_desks SET current_status = 'AVAILABLE' WHERE id = :seatId",
                    new MapSqlParameterSource("seatId", seatId));

            if (libraryId != null && seatId != null) {
                try {
                    broadcaster.broadcastSeatUpdate(libraryId, seatId, "AVAILABLE");
                } catch (Exception ignored) {}
            }

            notificationService.push(studentId,
                    String.format("Session Ended: Your seat %s was automatically released due to being away for over 45 minutes.", seatCode),
                    Map.of("action", "AUTO_VACATED_AWAY", "bookingId", bookingId));

            if (ownerId != null) {
                notificationService.push(ownerId,
                        String.format("Seat %s freed: Student was absent for >45 minutes.", seatCode),
                        Map.of("action", "SEAT_FREED_EXCESSIVE_AWAY", "bookingId", bookingId, "seatCode", seatCode));
            }

            log.info("[SessionMonitoring] Auto-vacated booking {} due to excessive away time (>45m)", bookingId);
        }

        // ─────────────────────────────────────────────────────────────────
        // 4. Visitor 30-Minute Book Issue Overtime Sweep
        // ─────────────────────────────────────────────────────────────────
        try {
            String visitorOvertimeSql = """
                SELECT v.id, v.library_id, v.name, v.phone_number, l.owner_id
                FROM visitor_temp_passes v
                JOIN libraries l ON v.library_id = l.id
                WHERE v.purpose = 'BOOK_ISSUE'
                  AND v.is_checked_in = TRUE
                  AND v.removed_at IS NULL
                  AND v.checked_in_at <= :thirtyMinsAgo
                  AND v.overtime_notified_at IS NULL
                """;

            List<Map<String, Object>> overtimeVisitors = jdbcTemplate.queryForList(visitorOvertimeSql,
                    new MapSqlParameterSource("thirtyMinsAgo", Timestamp.from(thirtyMinsAgo)));

            for (Map<String, Object> v : overtimeVisitors) {
                UUID visitorId = (UUID) v.get("id");
                UUID ownerId = (UUID) v.get("owner_id");
                String name = (String) v.get("name");

                if (ownerId != null) {
                    notificationService.push(ownerId,
                            String.format("Overtime Alert: Visitor '%s' has exceeded the 30-minute Book Issue window.", name),
                            Map.of("action", "VISITOR_OVERTIME_ALERT", "visitorId", visitorId, "name", name));
                }

                jdbcTemplate.update("UPDATE visitor_temp_passes SET overtime_notified_at = :now WHERE id = :id",
                        new MapSqlParameterSource("now", nowTs).addValue("id", visitorId));

                log.info("[SessionMonitoring] Flagged overtime for Book Issue visitor {} ({})", name, visitorId);
            }
        } catch (Exception ignored) {
            // Table or columns may be pending migration
        }
    }
}
