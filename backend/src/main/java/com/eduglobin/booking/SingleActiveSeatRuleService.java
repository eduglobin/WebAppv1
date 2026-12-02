package com.eduglobin.booking;

import com.eduglobin.common.EduGlobinException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class SingleActiveSeatRuleService {

    private final NamedParameterJdbcTemplate jdbcTemplate;

    @Value("${eduglobin.institute.single-seat-scope:PER_LIBRARY}")
    private String singleSeatScope;

    public SingleActiveSeatRuleService(NamedParameterJdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Enforces Module 41: Institute - One Active Seat Per Student.
     * Ignores existing bookings for the requested seat ID to allow seamless top-up / extension.
     */
    public void enforce(UUID studentId, UUID libraryId, UUID requestingSeatId) {
        enforce(studentId, libraryId, requestingSeatId, null);
    }

    /**
     * Enforces Module 41: Institute - One Active Seat Per Student.
     * Ignores existing bookings for the requested seat ID to allow seamless top-up / extension.
     * Also ignores bookings sharing the same rebookGroupId so split rebooking legs are treated as one session.
     */
    public void enforce(UUID studentId, UUID libraryId, UUID requestingSeatId, UUID rebookGroupId) {
        enforceForWindow(studentId, libraryId, requestingSeatId, rebookGroupId, null, null);
    }

    /**
     * Enforces one seat per student within the requested booking time window.
     * Allows non-overlapping bookings across different slots or future days in the 3-day horizon,
     * while strictly blocking another booking (same seat or different seat) that overlaps [requestedStart, requestedEnd).
     */
    public void enforceForWindow(
            UUID studentId,
            UUID libraryId,
            UUID requestingSeatId,
            UUID rebookGroupId,
            java.time.Instant requestedStart,
            java.time.Instant requestedEnd
    ) {
        if (studentId == null || libraryId == null) return;

        // 1. Query active seat bookings (BOOKED, IN_USE) that haven't expired
        StringBuilder sql = new StringBuilder(
                "SELECT COUNT(*) FROM bookings b " +
                "WHERE b.student_id = :studentId " +
                "AND b.status IN ('BOOKED', 'IN_USE') "
        );

        MapSqlParameterSource params = new MapSqlParameterSource("studentId", studentId);

        if (requestedStart != null && requestedEnd != null) {
            sql.append("AND (b.valid_from IS NULL OR b.valid_from < :requestedEnd) ");
            sql.append("AND (b.valid_until IS NULL OR b.valid_until > :requestedStart) ");
            params.addValue("requestedStart", java.sql.Timestamp.from(requestedStart));
            params.addValue("requestedEnd", java.sql.Timestamp.from(requestedEnd));
        } else {
            sql.append("AND (b.valid_until IS NULL OR b.valid_until > NOW()) ");
        }

        if ("PER_LIBRARY".equalsIgnoreCase(singleSeatScope)) {
            sql.append(" AND b.library_id = :libraryId");
            params.addValue("libraryId", libraryId);
        }

        // Only exempt same seat when no explicit time window was provided (legacy extension compatibility)
        if (requestingSeatId != null && (requestedStart == null || requestedEnd == null)) {
            sql.append(" AND (b.seat_id IS NULL OR b.seat_id != :requestingSeatId)");
            params.addValue("requestingSeatId", requestingSeatId);
        }

        if (rebookGroupId != null) {
            // Exclude bookings in the same continuous rebook session
            sql.append(" AND (b.rebook_group_id IS NULL OR b.rebook_group_id != :rebookGroupId)");
            params.addValue("rebookGroupId", rebookGroupId);
        }

        Integer activeCount = jdbcTemplate.queryForObject(sql.toString(), params, Integer.class);

        if (activeCount != null && activeCount > 0) {
            throw new EduGlobinException(
                    "You have already booked a seat for this time slot. One student can only book one seat per time slot."
            );
        }
    }

    public boolean hasActiveBooking(UUID studentId, UUID libraryId) {
        if (studentId == null || libraryId == null) return false;
        try {
            enforce(studentId, libraryId, null);
            return false;
        } catch (EduGlobinException e) {
            return true;
        }
    }
}
