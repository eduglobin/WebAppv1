-- V42: 4-digit temporary step-out return code & owner queue priority override
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS temp_out_return_code VARCHAR(8);

ALTER TABLE seat_queue_entries
    ADD COLUMN IF NOT EXISTS owner_priority_boost INT NOT NULL DEFAULT 0;
