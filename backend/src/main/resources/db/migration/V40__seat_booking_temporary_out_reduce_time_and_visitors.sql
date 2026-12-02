-- V40__seat_booking_temporary_out_reduce_time_and_visitors.sql
-- Schema extensions for Temporary Out with Reason, Reduce Booking Time,
-- 15-Minute Reminders, Away Warnings, and Purpose-Driven Visitor Passes

-- 1. Extend bookings table for Temporary Out and Session Reduction
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS is_temporarily_out BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS stepped_out_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS stepped_out_reason VARCHAR(100),
    ADD COLUMN IF NOT EXISTS max_away_minutes INT DEFAULT 45,
    ADD COLUMN IF NOT EXISTS away_warning_notified_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS reduced_by_minutes INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS original_valid_until TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS time_reduced_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS ending_soon_notified_at TIMESTAMP WITH TIME ZONE;

-- Relax/update vacated_via check constraint if exists
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_vacated_via_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_vacated_via_check
    CHECK (vacated_via IN ('SELF', 'OWNER_REQUEST_ACCEPTED', 'VACATE_TOKEN', 'OWNER_RELEASED_AFTER_EXPIRY', 'SYSTEM', 'ADMIN_FORCE_RELEASE_AWAY', 'SYSTEM_EXCESSIVE_AWAY') OR vacated_via IS NULL);

-- 2. Extend seat_desks current_status constraint to include TEMPORARY_OUT
ALTER TABLE seat_desks DROP CONSTRAINT IF EXISTS seat_desks_current_status_check;
ALTER TABLE seat_desks ADD CONSTRAINT seat_desks_current_status_check
    CHECK (current_status IN ('AVAILABLE', 'LOCKED', 'BOOKED', 'IN_USE', 'MAINTENANCE', 'TEMPORARY_OUT'));

-- 3. Extend visitor_temp_passes for Purpose-Driven Visitors (Book Issue 30-min window, Meeting, Study)
ALTER TABLE visitor_temp_passes
    ADD COLUMN IF NOT EXISTS purpose VARCHAR(30) DEFAULT 'STUDY',
    ADD COLUMN IF NOT EXISTS window_minutes INT DEFAULT 30,
    ADD COLUMN IF NOT EXISTS is_checked_in BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS overtime_notified_at TIMESTAMP WITH TIME ZONE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_visitor_temp_passes_purpose') THEN
        ALTER TABLE visitor_temp_passes ADD CONSTRAINT chk_visitor_temp_passes_purpose
            CHECK (purpose IN ('BOOK_ISSUE', 'MEETING', 'STUDY', 'OTHER'));
    END IF;
END $$;
