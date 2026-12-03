package com.eduglobin.sim;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

@Configuration
@Profile("sim")
public class SimClockConfig {

    @Bean
    public Clock clock(@Value("${sim.time-scale:1}") double scale) {
        return new ScaledClock(Instant.now(), scale);
    }

    public static class ScaledClock extends Clock {
        private final Instant base;
        private final long realStart = System.nanoTime();
        private final double scale;

        public ScaledClock(Instant base, double scale) {
            this.base = base;
            this.scale = scale;
        }

        @Override
        public Instant instant() {
            return base.plusNanos((long) ((System.nanoTime() - realStart) * scale));
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId z) {
            return this;
        }
    }
}
