package com.eduglobin.booking;

import jakarta.validation.constraints.Min;

public record ReduceTimeRequest(
    @Min(value = 15, message = "Reduction must be at least 15 minutes")
    int reduceMinutes,
    String reason
) {}
