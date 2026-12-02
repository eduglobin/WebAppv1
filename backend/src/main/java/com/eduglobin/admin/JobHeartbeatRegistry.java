package com.eduglobin.admin;

import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class JobHeartbeatRegistry {

    public static class JobStatus {
        public String jobName;
        public Instant lastRunAt;
        public Instant lastSuccessAt;
        public long lastDurationMs;
        public long totalRuns;
        public long failureCount;
        public String lastError;
        public String status;
    }

    private final ConcurrentHashMap<String, JobStatus> registry = new ConcurrentHashMap<>();

    public void recordSuccess(String jobName, long durationMs) {
        JobStatus s = registry.computeIfAbsent(jobName, k -> new JobStatus());
        s.jobName = jobName;
        Instant now = Instant.now();
        s.lastRunAt = now;
        s.lastSuccessAt = now;
        s.lastDurationMs = durationMs;
        s.totalRuns++;
        s.lastError = null;
        s.status = "HEALTHY";
    }

    public void recordFailure(String jobName, long durationMs, String error) {
        JobStatus s = registry.computeIfAbsent(jobName, k -> new JobStatus());
        s.jobName = jobName;
        s.lastRunAt = Instant.now();
        s.lastDurationMs = durationMs;
        s.totalRuns++;
        s.failureCount++;
        s.lastError = error;
        s.status = "ERROR";
    }

    public List<Map<String, Object>> getSnapshot() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (JobStatus s : registry.values()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("jobName", s.jobName);
            m.put("status", s.status);
            m.put("lastRunAt", s.lastRunAt != null ? s.lastRunAt.toString() : null);
            m.put("lastSuccessAt", s.lastSuccessAt != null ? s.lastSuccessAt.toString() : null);
            m.put("lastDurationMs", s.lastDurationMs);
            m.put("totalRuns", s.totalRuns);
            m.put("failureCount", s.failureCount);
            m.put("lastError", s.lastError);
            list.add(m);
        }
        list.sort(Comparator.comparing(m -> String.valueOf(m.get("jobName"))));
        return list;
    }
}
