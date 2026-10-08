export type SeatStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'IN_USE' | 'MAINTENANCE';

export interface Seat {
  id: string;
  seatCode: string;
  row_idx: number;
  col_idx: number;
  status: SeatStatus;
  is_girls_only?: boolean;
  is_sofa?: boolean;
  is_free?: boolean;
  has_power_socket?: boolean;
  seat_type?: string;
  custom_type_name?: string;
  custom_type_icon?: string;
  dist_to_ac_m?: number;
  dist_to_door_m?: number;
  allocation_type?: string;
}

export interface Shift {
  id: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  daily_price: number;
  monthly_price: number;
  freeCount?: number;
}

export interface LibraryInfo {
  id: string;
  name: string;
  city: string;
  locality: string;
  state: string;
  contact_number?: string;
  address?: string;
  email?: string;
  locker_mode: 'NO_LOCKERS' | 'FREE_LOCKERS' | 'PAID_MANAGED';
  seating_type: string;
  isFree?: boolean;
  is_free?: boolean;
  allowVisitorPasses?: boolean;
  allow_visitor_passes?: boolean;
  libraryCategory?: string;
  library_category?: string;
  allowedEmailDomain?: string;
  allowed_email_domain?: string;
  total_seats?: number;
}
