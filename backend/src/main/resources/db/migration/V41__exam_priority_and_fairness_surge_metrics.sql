-- V41__exam_priority_and_fairness_surge_metrics.sql
-- Sub-theme 4 & Sub-theme 6: Exam-Based Priority Index, Surge Protection, and Rejection Analysis

-- 1. Library-level configuration for Exam Priority and Surge Protection
ALTER TABLE libraries
    ADD COLUMN IF NOT EXISTS exam_priority_enabled BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS exam_weight DOUBLE PRECISION DEFAULT 150.0,
    ADD COLUMN IF NOT EXISTS surge_protection_mode VARCHAR(30) DEFAULT 'TOKEN_BUCKET';

-- 2. Extend student wallets with surge credits (Sub-theme 6: Credit-Based Surge Management)
ALTER TABLE student_wallets
    ADD COLUMN IF NOT EXISTS surge_credits INT DEFAULT 0;

-- 3. Student Exam Schedule Table (Sub-theme 4: Exam-Proximity Priority Index)
CREATE TABLE IF NOT EXISTS student_exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    library_id UUID REFERENCES libraries(id) ON DELETE CASCADE,
    subject_code VARCHAR(50) NOT NULL,
    subject_name VARCHAR(150),
    exam_start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    exam_end_time TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_student_exams_lookup
    ON student_exams (student_id, exam_start_time);

CREATE INDEX IF NOT EXISTS idx_student_exams_library
    ON student_exams (library_id, exam_start_time);

-- 4. Booking Rejections Telemetry Table (Sub-theme 6: Rejection Analysis)
CREATE TABLE IF NOT EXISTS booking_rejections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    library_id UUID REFERENCES libraries(id) ON DELETE CASCADE,
    rejection_reason VARCHAR(60) NOT NULL,
    attempted_slot_minutes INT DEFAULT 60,
    has_upcoming_exam BOOLEAN DEFAULT FALSE,
    surge_credits_awarded INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_booking_rejections_lib_time
    ON booking_rejections (library_id, created_at);

CREATE INDEX IF NOT EXISTS idx_booking_rejections_reason
    ON booking_rejections (rejection_reason);

