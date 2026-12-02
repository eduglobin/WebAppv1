package com.eduglobin.admin;

import com.eduglobin.audit.AuditLogService;
import com.eduglobin.common.ApiResponse;
import com.eduglobin.common.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Day 6 — Central Admin Console API.
 *
 * <p>Provides the overview dashboard metrics, cross-library oversight,
 * and library suspension capabilities.
 */
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminOverviewController {

    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final AuditLogService auditLogService;

    public AdminOverviewController(NamedParameterJdbcTemplate jdbcTemplate,
                                   AuditLogService auditLogService) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditLogService = auditLogService;
    }

    // ─── Part 1: Dashboard Overview ──────────────────────────────────────────

    /**
     * GET /api/v1/admin/overview — single glanceable overview with count badges.
     */
    @GetMapping("/overview")
    public ResponseEntity<ApiResponse<Map<String, Object>>> overview() {
        int pendingApprovals = countQuery(
            "SELECT COUNT(*) FROM libraries WHERE approval_status = 'PENDING_APPROVAL'"
        );
        int pendingPriceChanges = countQuery(
            "SELECT COUNT(*) FROM shifts WHERE price_change_status = 'PENDING_ADMIN_APPROVAL'"
        );
        int escalatedDisputes = countQuery(
            "SELECT COUNT(*) FROM booking_disputes WHERE resolution_status = 'ESCALATED'"
        );
        int openSupportTickets = countQuery(
            "SELECT COUNT(*) FROM complaint_tickets WHERE scope = 'PLATFORM_SUPPORT' AND status != 'RESOLVED'"
        );
        int totalActiveLibraries = countQuery(
            "SELECT COUNT(*) FROM libraries WHERE approval_status = 'APPROVED' AND is_published = TRUE"
        );
        int totalActiveStudents = countQuery(
            "SELECT COUNT(*) FROM profiles WHERE role = 'STUDENT' AND account_status = 'ACTIVE'"
        );

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("pendingApprovals", pendingApprovals);
        data.put("pendingPriceChanges", pendingPriceChanges);
        data.put("escalatedDisputes", escalatedDisputes);
        data.put("openSupportTickets", openSupportTickets);
        data.put("totalActiveLibraries", totalActiveLibraries);
        data.put("totalActiveStudents", totalActiveStudents);

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    // ─── Part 7: Cross-Library Oversight ─────────────────────────────────────

    /**
     * GET /api/v1/admin/oversight — read-only aggregated view per library.
     */
    @GetMapping("/oversight")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> oversight() {
        String sql = """
            SELECT
                l.id, l.name, l.city, l.approval_status, l.is_published,
                COALESCE(l.library_category, 'PRIVATE') AS library_category,
                COUNT(sd.id) AS total_seats,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id AND b.status = 'IN_USE'), 0
                ) AS live_in_use,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id AND b.status = 'BOOKED'
                       AND b.valid_from <= NOW() AND b.valid_until > NOW()), 0
                ) AS live_booked_now,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id
                       AND ((b.status = 'IN_USE') OR (b.status = 'BOOKED' AND b.valid_from <= NOW() AND b.valid_until > NOW()))), 0
                ) AS occupied_seats,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id AND b.status = 'BOOKED' AND b.valid_from > NOW()), 0
                ) AS upcoming_3d,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id AND b.status = 'IN_USE' AND b.valid_until < NOW()), 0
                ) AS overstay_count,
                COALESCE(
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.library_id = l.id AND b.status = 'BOOKED' AND b.checked_in_at IS NULL
                       AND b.valid_from < NOW() - INTERVAL '15 minutes' AND b.valid_until > NOW()), 0
                ) AS no_show_count,
                COALESCE(
                    (SELECT COUNT(*) FROM seat_queue_entries sq
                     WHERE sq.library_id = l.id AND sq.status IN ('WAITING', 'OFFERED')), 0
                ) AS waiting_queue_count,
                COALESCE(
                    (SELECT COUNT(*) FROM student_library_profiles slp
                     WHERE slp.library_id = l.id), 0
                ) AS verified_students_count,
                COALESCE(
                    (SELECT COUNT(*) FROM complaint_tickets ct
                     WHERE ct.library_id = l.id AND ct.status != 'RESOLVED'), 0
                ) AS open_complaints
            FROM libraries l
            LEFT JOIN seat_desks sd ON sd.library_id = l.id
            GROUP BY l.id
            ORDER BY l.name
            """;

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql, new MapSqlParameterSource());
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    // ─── Part 8: Suspend Library ─────────────────────────────────────────────

    /**
     * POST /api/v1/admin/libraries/{libraryId}/suspend — immediately unpublish.
     */
    @PostMapping("/libraries/{libraryId}/suspend")
    public ResponseEntity<ApiResponse<String>> suspendLibrary(
            @PathVariable UUID libraryId,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal Jwt jwt) {

        String adminId = UserPrincipal.getUserId(jwt);
        String reason = body != null ? body.getOrDefault("reason", "") : "";
        if (reason.isBlank()) {
            return ResponseEntity.badRequest()
                .body(ApiResponse.error("A suspension reason is mandatory."));
        }

        // Suspend the library
        int updated = jdbcTemplate.update(
            "UPDATE libraries SET approval_status = 'SUSPENDED', is_published = FALSE WHERE id = :id",
            new MapSqlParameterSource("id", libraryId)
        );
        if (updated == 0) {
            return ResponseEntity.badRequest()
                .body(ApiResponse.error("Library not found: " + libraryId));
        }

        // Suspend the owner's account
        jdbcTemplate.update(
            "UPDATE profiles SET account_status = 'SUSPENDED' WHERE id = " +
            "(SELECT owner_id FROM libraries WHERE id = :id)",
            new MapSqlParameterSource("id", libraryId)
        );

        auditLogService.write(
            UUID.fromString(adminId), "SUPER_ADMIN", "LIBRARY_SUSPENDED",
            "library", libraryId, null,
            "{\"reason\":\"" + reason.replace("\"", "\\\"") + "\"}"
        );

        return ResponseEntity.ok(ApiResponse.success("Library suspended. It has been removed from search results."));
    }

    /**
     * POST /api/v1/admin/libraries/{libraryId}/unsuspend — reinstate a suspended library.
     */
    @PostMapping("/libraries/{libraryId}/unsuspend")
    public ResponseEntity<ApiResponse<String>> unsuspendLibrary(
            @PathVariable UUID libraryId,
            @AuthenticationPrincipal Jwt jwt) {

        String adminId = UserPrincipal.getUserId(jwt);

        jdbcTemplate.update(
            "UPDATE libraries SET approval_status = 'APPROVED', is_published = TRUE WHERE id = :id AND approval_status = 'SUSPENDED'",
            new MapSqlParameterSource("id", libraryId)
        );
        jdbcTemplate.update(
            "UPDATE profiles SET account_status = 'ACTIVE' WHERE id = " +
            "(SELECT owner_id FROM libraries WHERE id = :id)",
            new MapSqlParameterSource("id", libraryId)
        );

        auditLogService.write(
            UUID.fromString(adminId), "SUPER_ADMIN", "LIBRARY_UNSUSPENDED",
            "library", libraryId, null, null
        );

        return ResponseEntity.ok(ApiResponse.success("Library reinstated and published."));
    }


    // ─── Helpers ─────────────────────────────────────────────────────────────

    private int countQuery(String sql) {
        Integer count = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource(), Integer.class);
        return count != null ? count : 0;
    }
}
