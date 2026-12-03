package com.eduglobin.booking;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

@Service
public class FairShareQueueService {

    private final NamedParameterJdbcTemplate jdbcTemplate;

    // Platform config fallback values if not found in db
    private static final double USAGE_WEIGHT = 1.0;
    private static final double WAIT_WEIGHT = 2.0;
    private static final double OVERSTAY_WEIGHT = 0.5;
    private static final double DEFAULT_EXAM_WEIGHT = 150.0;
    private static final double SURGE_CREDIT_WEIGHT = 5.0;

    public FairShareQueueService(NamedParameterJdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public SeatQueueEntryDto selectFairestMatch(List<SeatQueueEntryDto> waitingEntries) {
        return selectFairestMatch(waitingEntries, null);
    }

    public SeatQueueEntryDto selectFairestMatch(List<SeatQueueEntryDto> waitingEntries, UUID libraryId) {
        return waitingEntries.stream()
                .min(Comparator.comparingDouble(entry -> fairnessScore(entry, libraryId)))
                .orElseThrow();
    }

    public double calculateFairnessScore(SeatQueueEntryDto entry, UUID libraryId) {
        return fairnessScore(entry, libraryId);
    }

    private double fairnessScore(SeatQueueEntryDto entry, UUID libraryId) {
        double minutesUsedThisWeek = getMinutesUsedThisWeek(entry.getStudentId());
        double overstayMinutes = getStudentOverstayMinutesLast30Days(entry.getStudentId());
        
        // Wait time in minutes
        double minutesWaited = 0;
        if (entry.getCreatedAt() != null) {
            minutesWaited = Duration.between(entry.getCreatedAt(), Instant.now()).toMinutes();
        }

        // Sub-theme 4: Exam Priority Index (enabled per institute)
        double examUrgencyFactor = 0.0;
        double examWeight = DEFAULT_EXAM_WEIGHT;
        if (libraryId != null && isExamPriorityEnabled(libraryId)) {
            examUrgencyFactor = getExamUrgencyFactor(entry.getStudentId(), libraryId);
            examWeight = getExamWeight(libraryId);
        }

        // Sub-theme 6: Surge credits from student wallet
        int surgeCredits = getStudentSurgeCredits(entry.getStudentId());

        // Owner priority override (each boost step = -1000.0 so boosted entries rank first;
        // non-boosted entries continue to follow the fairness algorithm)
        int ownerBoost = getOwnerPriorityBoost(entry.getId());

        // Lower score wins. Heavy recent usage & overstays push score up (worse priority).
        // Longer wait time, upcoming exams, and surge credits pull score down (better priority).
        return (minutesUsedThisWeek * USAGE_WEIGHT)
                + (overstayMinutes * OVERSTAY_WEIGHT)
                - (minutesWaited * WAIT_WEIGHT)
                - (examUrgencyFactor * examWeight)
                - (surgeCredits * SURGE_CREDIT_WEIGHT)
                - (ownerBoost * 1000.0);
    }

    private int getOwnerPriorityBoost(UUID entryId) {
        if (entryId == null) return 0;
        try {
            Integer boost = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(owner_priority_boost, 0) FROM seat_queue_entries WHERE id = :id",
                    new MapSqlParameterSource("id", entryId),
                    Integer.class
            );
            return boost != null ? boost : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    public boolean isExamPriorityEnabled(UUID libraryId) {
        if (libraryId == null) return false;
        try {
            String sql = "SELECT COALESCE(exam_priority_enabled, FALSE) FROM libraries WHERE id = :libId";
            Boolean enabled = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource("libId", libraryId), Boolean.class);
            return Boolean.TRUE.equals(enabled);
        } catch (Exception e) {
            return false;
        }
    }

    public double getExamWeight(UUID libraryId) {
        if (libraryId == null) return DEFAULT_EXAM_WEIGHT;
        try {
            String sql = "SELECT COALESCE(exam_weight, 150.0) FROM libraries WHERE id = :libId";
            Double weight = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource("libId", libraryId), Double.class);
            return weight != null ? weight : DEFAULT_EXAM_WEIGHT;
        } catch (Exception e) {
            return DEFAULT_EXAM_WEIGHT;
        }
    }

    public double getExamUrgencyFactor(UUID studentId, UUID libraryId) {
        try {
            String sql = "SELECT MIN(exam_start_time) FROM student_exams " +
                    "WHERE student_id = :studentId " +
                    (libraryId != null ? "AND (library_id = :libId OR library_id IS NULL) " : "") +
                    "AND exam_start_time >= NOW() AND exam_start_time <= NOW() + INTERVAL '48 hours'";
            
            MapSqlParameterSource params = new MapSqlParameterSource("studentId", studentId);
            if (libraryId != null) params.addValue("libId", libraryId);
            
            Timestamp nextExam = jdbcTemplate.queryForObject(sql, params, Timestamp.class);
            if (nextExam == null) return 0.0;
            
            Instant examTime = nextExam.toInstant();
            long hoursUntil = Duration.between(Instant.now(), examTime).toHours();
            if (hoursUntil <= 24) {
                return 1.0; // Next-day or within 24h exam (maximum priority pull)
            } else {
                return 0.5; // Within 48 hours exam
            }
        } catch (Exception e) {
            return 0.0;
        }
    }

    public int getStudentSurgeCredits(UUID studentId) {
        try {
            String sql = "SELECT COALESCE(surge_credits, 0) FROM student_wallets WHERE student_id = :studentId";
            Integer credits = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource("studentId", studentId), Integer.class);
            return credits != null ? credits : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    private double getStudentOverstayMinutesLast30Days(UUID studentId) {
        String sql = "SELECT COALESCE(SUM(overstay_minutes), 0) FROM bookings WHERE student_id = :studentId AND created_at >= NOW() - INTERVAL '30 days'";
        Integer min = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource("studentId", studentId), Integer.class);
        return min != null ? min : 0.0;
    }

    private double getMinutesUsedThisWeek(UUID studentId) {
        String sql = "SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (completed_at - checked_in_at))/60), 0) AS minutes_used_this_week " +
                     "FROM bookings WHERE student_id = :studentId AND created_at >= NOW() - INTERVAL '7 days'";
        Double minutes = jdbcTemplate.queryForObject(sql, new MapSqlParameterSource("studentId", studentId), Double.class);
        return minutes != null ? minutes : 0.0;
    }
}
