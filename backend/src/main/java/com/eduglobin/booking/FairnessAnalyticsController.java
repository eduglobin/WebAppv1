package com.eduglobin.booking;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(origins = "*")
public class FairnessAnalyticsController {

    private final FairnessAnalyticsService analyticsService;

    public FairnessAnalyticsController(FairnessAnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/analytics/fairness-metrics")
    public ResponseEntity<Map<String, Object>> getFairnessMetrics(
            @RequestParam(required = false) UUID libraryId) {
        return ResponseEntity.ok(analyticsService.getFairnessMetrics(libraryId));
    }

    @GetMapping("/analytics/rejections")
    public ResponseEntity<Map<String, Object>> getRejectionAnalysis(
            @RequestParam(required = false) UUID libraryId) {
        return ResponseEntity.ok(analyticsService.getRejectionAnalysis(libraryId));
    }

    @PostMapping("/analytics/rejections")
    public ResponseEntity<Map<String, String>> logRejection(
            @RequestBody Map<String, Object> payload) {
        UUID studentId = payload.get("studentId") != null ? UUID.fromString(payload.get("studentId").toString()) : null;
        UUID libraryId = payload.get("libraryId") != null ? UUID.fromString(payload.get("libraryId").toString()) : null;
        String reason = payload.getOrDefault("rejectionReason", "CAPACITY_EXHAUSTED").toString();
        int slotMins = payload.get("attemptedSlotMinutes") != null ? Integer.parseInt(payload.get("attemptedSlotMinutes").toString()) : 60;
        boolean hasExam = Boolean.parseBoolean(payload.getOrDefault("hasUpcomingExam", "false").toString());
        int credits = payload.get("surgeCreditsAwarded") != null ? Integer.parseInt(payload.get("surgeCreditsAwarded").toString()) : 0;

        analyticsService.recordRejection(studentId, libraryId, reason, slotMins, hasExam, credits);
        return ResponseEntity.ok(Map.of("status", "REJECTION_LOGGED"));
    }

    @PostMapping("/analytics/simulate-burst")
    public ResponseEntity<Map<String, Object>> runBurstSimulation(
            @RequestBody Map<String, Object> req) {
        int totalUsers = req.get("totalUsers") != null ? Integer.parseInt(req.get("totalUsers").toString()) : 20000;
        int concurrency = req.get("concurrency") != null ? Integer.parseInt(req.get("concurrency").toString()) : 200;
        boolean enableExamPriority = Boolean.parseBoolean(req.getOrDefault("enableExamPriority", "true").toString());
        UUID libraryId = req.get("libraryId") != null ? UUID.fromString(req.get("libraryId").toString()) : null;

        Map<String, Object> simResult = analyticsService.runSurgeSimulation(totalUsers, concurrency, libraryId, enableExamPriority);
        return ResponseEntity.ok(simResult);
    }

    @PostMapping("/institute/exam-priority/toggle")
    public ResponseEntity<Map<String, Object>> toggleExamPriority(
            @RequestBody Map<String, Object> req) {
        UUID libraryId = UUID.fromString(req.get("libraryId").toString());
        boolean enabled = Boolean.parseBoolean(req.get("enabled").toString());
        Double weight = req.get("weight") != null ? Double.parseDouble(req.get("weight").toString()) : 150.0;

        analyticsService.toggleExamPriority(libraryId, enabled, weight);
        return ResponseEntity.ok(Map.of(
                "libraryId", libraryId,
                "examPriorityEnabled", enabled,
                "examWeight", weight,
                "message", "Exam Priority setting updated successfully."
        ));
    }

    @PostMapping("/institute/students/exams")
    public ResponseEntity<Map<String, Object>> scheduleStudentExam(
            @RequestBody Map<String, Object> req) {
        UUID studentId = UUID.fromString(req.get("studentId").toString());
        UUID libraryId = req.get("libraryId") != null ? UUID.fromString(req.get("libraryId").toString()) : null;
        String subjectCode = req.get("subjectCode").toString();
        String subjectName = req.getOrDefault("subjectName", subjectCode).toString();
        String startTimeStr = req.get("examStartTime").toString();
        Instant startTime = Instant.parse(startTimeStr);

        analyticsService.addStudentExam(studentId, libraryId, subjectCode, subjectName, startTime);
        return ResponseEntity.ok(Map.of(
                "studentId", studentId,
                "subjectCode", subjectCode,
                "examStartTime", startTime.toString(),
                "status", "SCHEDULED"
        ));
    }

    @GetMapping("/institute/students/exams/{libraryId}")
    public ResponseEntity<List<Map<String, Object>>> getUpcomingExams(
            @PathVariable UUID libraryId) {
        return ResponseEntity.ok(analyticsService.getUpcomingExams(libraryId));
    }
}

