-- EduGlobin 72h Replay Post-Run DB Integrity & Audit Coverage Queries

-- 1. Hard Invariant: Zero duplicate (seat_id, valid_from) active bookings (must return 0 rows)
SELECT seat_id, valid_from, COUNT(*) AS cnt
FROM bookings
WHERE status IN ('BOOKED', 'IN_USE')
GROUP BY seat_id, valid_from
HAVING COUNT(*) > 1;

-- 2. Hard Invariant: Zero overlapping active bookings on the same seat (must return 0 rows)
SELECT b1.id AS booking_1, b2.id AS booking_2, b1.seat_id,
       b1.valid_from AS b1_from, b1.valid_until AS b1_until,
       b2.valid_from AS b2_from, b2.valid_until AS b2_until
FROM bookings b1
JOIN bookings b2
  ON b1.seat_id = b2.seat_id
 AND b1.id < b2.id
 AND b1.status NOT IN ('CANCELLED', 'EXPIRED')
 AND b2.status NOT IN ('CANCELLED', 'EXPIRED')
 AND b1.valid_from < b2.valid_until
 AND b2.valid_from < b1.valid_until;

-- 3. Audit Coverage Counts (compare against events.csv counts)
SELECT 'BOOKINGS_TOTAL' AS metric, COUNT(*) AS db_count FROM bookings
UNION ALL
SELECT 'BOOKINGS_WALKIN', COUNT(*) FROM bookings WHERE booking_source = 'WALK_IN'
UNION ALL
SELECT 'CHECKIN_SCANS', COUNT(*) FROM checkin_scan_logs
UNION ALL
SELECT 'QUEUE_ENTRIES', COUNT(*) FROM seat_queue_entries
UNION ALL
SELECT 'AUDIT_' || action, COUNT(*) FROM audit_logs GROUP BY action
ORDER BY metric;
