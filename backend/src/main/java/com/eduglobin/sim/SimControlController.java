package com.eduglobin.sim;

import com.eduglobin.common.ApiResponse;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/**
 * Config-gated simulation control endpoints (active ONLY when spring.profiles.active includes "sim").
 * Does not affect production behavior or security.
 */
@RestController
@Profile("sim")
@RequestMapping("/sim")
public class SimControlController {

    private final NamedParameterJdbcTemplate jdbc;
    private final Map<Integer, String> simTokens = new LinkedHashMap<>();
    private UUID simLibraryId;
    private final List<UUID> simSeatIds = new ArrayList<>();

    public SimControlController(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostMapping("/reset")
    public ResponseEntity<ApiResponse<Map<String, Object>>> reset() {
        if (simLibraryId != null) {
            jdbc.update("DELETE FROM bookings WHERE library_id = :libId", new MapSqlParameterSource("libId", simLibraryId));
            jdbc.update("DELETE FROM seat_queue_entries WHERE library_id = :libId", new MapSqlParameterSource("libId", simLibraryId));
            jdbc.update("UPDATE seat_desks SET current_status = 'AVAILABLE' WHERE library_id = :libId", new MapSqlParameterSource("libId", simLibraryId));
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("status", "RESET_OK", "libraryId", String.valueOf(simLibraryId))));
    }

    @PostMapping("/seed")
    public ResponseEntity<ApiResponse<Map<String, Object>>> seed(@RequestBody Map<String, Object> body) {
        int users = body.get("users") != null ? Integer.parseInt(body.get("users").toString()) : 100;
        int seats = body.get("seats") != null ? Integer.parseInt(body.get("seats").toString()) : 100;

        List<UUID> libs = jdbc.queryForList("SELECT id FROM libraries ORDER BY created_at ASC LIMIT 1", new MapSqlParameterSource(), UUID.class);
        if (!libs.isEmpty()) {
            simLibraryId = libs.get(0);
            simSeatIds.clear();
            simSeatIds.addAll(jdbc.queryForList(
                    "SELECT id FROM seat_desks WHERE library_id = :libId ORDER BY seat_code ASC LIMIT :lim",
                    new MapSqlParameterSource("libId", simLibraryId).addValue("lim", seats),
                    UUID.class));
        }

        simTokens.clear();
        for (int i = 0; i < users; i++) {
            simTokens.put(i, "sim-token-user-" + i);
        }

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "libraryId", String.valueOf(simLibraryId),
                "seatCount", simSeatIds.size(),
                "seatIds", simSeatIds,
                "userCount", simTokens.size()
        )));
    }

    @GetMapping("/tokens")
    public ResponseEntity<ApiResponse<Map<Integer, String>>> getTokens() {
        return ResponseEntity.ok(ApiResponse.success(simTokens));
    }
}
