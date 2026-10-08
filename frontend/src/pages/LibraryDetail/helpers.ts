import { Shift } from './types';

export function formatTime(t: string) {
  if (!t) return '';
  const [h, m] = t.split(':');
  const hour = parseInt(h, 10);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
}

export const DEFAULT_SHIFTS: Shift[] = [
  { id: '11111111-1111-1111-1111-111111111111', shift_name: 'Morning Slot 1 (6 AM - 9 AM)', start_time: '06:00:00', end_time: '09:00:00', daily_price: 150, monthly_price: 800, freeCount: 5 },
  { id: '22222222-2222-2222-2222-222222222222', shift_name: 'Morning Slot 2 (9 AM - 12 PM)', start_time: '09:00:00', end_time: '12:00:00', daily_price: 150, monthly_price: 800, freeCount: 3 },
  { id: '33333333-3333-3333-3333-333333333333', shift_name: 'Afternoon Slot 1 (12 PM - 3 PM)', start_time: '12:00:00', end_time: '15:00:00', daily_price: 150, monthly_price: 800, freeCount: 4 },
  { id: '44444444-4444-4444-4444-444444444444', shift_name: 'Afternoon Slot 2 (3 PM - 6 PM)', start_time: '15:00:00', end_time: '18:00:00', daily_price: 150, monthly_price: 800, freeCount: 2 },
  { id: '55555555-5555-5555-5555-555555555555', shift_name: 'Evening Slot 1 (6 PM - 9 PM)', start_time: '18:00:00', end_time: '21:00:00', daily_price: 180, monthly_price: 900, freeCount: 6 },
  { id: '66666666-6666-6666-6666-666666666666', shift_name: 'Night Slot 1 (9 PM - 12 AM)', start_time: '21:00:00', end_time: '00:00:00', daily_price: 150, monthly_price: 700, freeCount: 8 },
  { id: '77777777-7777-7777-7777-777777777777', shift_name: 'Night Slot 2 (12 AM - 3 AM)', start_time: '00:00:00', end_time: '03:00:00', daily_price: 120, monthly_price: 600, freeCount: 12 },
  { id: '88888888-8888-8888-8888-888888888888', shift_name: 'Early Morning (3 AM - 6 AM)', start_time: '03:00:00', end_time: '06:00:00', daily_price: 120, monthly_price: 600, freeCount: 15 },
];
