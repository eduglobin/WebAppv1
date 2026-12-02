package com.eduglobin.booking;

import jakarta.validation.constraints.NotBlank;

public record TemporaryOutRequest(
    @NotBlank(message = "Reason is required")
    String reason,
    String notes,
    Integer maxAwayMinutes
) {}
