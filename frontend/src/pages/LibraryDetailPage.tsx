import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import Navbar from '../components/Navbar';
import { useSeatMapUpdates } from '../hooks/useSeatMapUpdates';
import { useTheme } from '../theme/ThemeContext';

import { SeatStatus, Seat, Shift, LibraryInfo } from './LibraryDetail/types';
import { formatTime, DEFAULT_SHIFTS } from './LibraryDetail/helpers';
import LibraryDetailInfo from './LibraryDetail/LibraryDetailInfo';
import SvgCurvedSeatMap from '../components/SeatMap/SvgCurvedSeatMap';



export default function LibraryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const [library, setLibrary] = useState<LibraryInfo | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSeat, setSelectedSeat] = useState<Seat | null>(null);
  const [seatLockToken, setSeatLockToken] = useState<string | null>(null);
  const [lockExpiresAt, setLockExpiresAt] = useState<number | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'SVG_BLUEPRINT' | 'ZONE_GRID'>('SVG_BLUEPRINT');
  const [layoutObjects, setLayoutObjects] = useState<any[]>([]);

  // Dynamic Hold countdown & Seat Zone Filter
    const [seatZoneFilter, setSeatZoneFilter] = useState<'ALL' | 'SOFA' | 'TABLE' | 'DESK' | 'SOCKET'>('ALL');
  const [bookingDateOffset, setBookingDateOffset] = useState<number>(0);
  const bookingDates = useMemo(() => {
    return [0, 1, 2, 3].map(offset => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return {
        offset,
        day: offset === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
        date: d.getDate(),
        month: d.toLocaleDateString('en-IN', { month: 'short' }),
        formatted: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
      };
    });
  }, []);

  const handleAutoSelectBestSeat = () => {
    const available = seats.filter(s => s.status === 'AVAILABLE');
    if (available.length === 0) {
      alert('No seats currently available in this shift. Please choose another shift or date.');
      return;
    }
    const best = available.find(s => s.seatCode.startsWith('B') && s.has_power_socket) 
              || available.find(s => s.seatCode.startsWith('T'))
              || available.find(s => s.is_sofa)
              || available[0];
    setSelectedSeat(best);
  };
  const [countdownSeconds, setCountdownSeconds] = useState(600);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 600));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Library photos from backend
  const [libraryPhotos, setLibraryPhotos] = useState<Array<{ id: string; url: string; caption?: string }>>([]);
  const [photoIndex, setPhotoIndex] = useState(0);

  // Active detail tab: overview | photos | reviews | rules
  const [activeDetailTab, setActiveDetailTab] = useState<'overview' | 'photos' | 'reviews' | 'rules'>('overview');

  // Real-time seat count per shift (replaces dummy freeCount)
  const [shiftFreeSeats, setShiftFreeSeats] = useState<Record<string, number>>({});

  // Dynamic Identity & Configurable KYC Requirements State
  const [identityRequirements, setIdentityRequirements] = useState<{
    fastPathZeroFields?: boolean;
    requirePhoneVerified?: boolean;
    requireAadhaarLast4?: boolean;
    requirePanMasked?: boolean;
    requireTargetExam?: boolean;
    requireCollegeName?: boolean;
    customFields?: Array<{ name: string; label: string; type: string; required: boolean }>;
  } | null>(null);
  const [showDynamicKycModal, setShowDynamicKycModal] = useState(false);
  const [dynamicKycError, setDynamicKycError] = useState<string | null>(null);
  const [dynamicKycForm, setDynamicKycForm] = useState<{
    fullName: string;
    phoneNumber: string;
    aadhaarLast4: string;
    panMasked: string;
    targetExam: string;
    collegeName: string;
    customFields: Record<string, string>;
  }>({
    fullName: '',
    phoneNumber: '',
    aadhaarLast4: '',
    panMasked: '',
    targetExam: 'UPSC',
    collegeName: '',
    customFields: {}
  });

  // Emergency VIP Guest Seat Modal State
  const [showEmergencyGuestModal, setShowEmergencyGuestModal] = useState(false);
  const [emergencyGuestSeat, setEmergencyGuestSeat] = useState<Seat | null>(null);
  const [emergencyGuestName, setEmergencyGuestName] = useState('');
  const [emergencyGuestDesignation, setEmergencyGuestDesignation] = useState('');

  const handleEmergencyGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyGuestSeat || !emergencyGuestName.trim() || !emergencyGuestDesignation.trim()) return;
    const seatToBook = emergencyGuestSeat;
    setSelectedSeat(seatToBook);
    setShowEmergencyGuestModal(false);
    handleCheckout({
      isEmergencyGuest: true,
      fullName: emergencyGuestName.trim(),
      collegeEmail: 'guest.emergency@eduglobin.com',
      collegeIdNumber: `EMERGENCY-GUEST-${Date.now().toString().slice(-4)}`,
      degreeProgram: emergencyGuestDesignation.trim(),
      branchDepartment: 'Emergency VIP Guest'
    });
  };

  const libCat = (library?.libraryCategory || library?.library_category || 'PRIVATE').toUpperCase();
  const isInstitute = libCat === 'INSTITUTE';
  const isGovernment = libCat === 'GOVERNMENT';

  // Custom time slot & Institute flexible slot mode
  const [timeMode, setTimeMode] = useState<'SHIFT' | 'CUSTOM'>('SHIFT');
  const [customStartTime, setCustomStartTime] = useState('09:00');
  const [customDurationMinutes, setCustomDurationMinutes] = useState(180);
  const [flexibleStartTime, setFlexibleStartTime] = useState<string>('NOW');
  const [flexibleDurationMinutes, setFlexibleDurationMinutes] = useState<number>(180); // Default 3h (range 1h..6h)
  const [instituteTimeMode, setInstituteTimeMode] = useState<'PRESET' | 'CUSTOM' | 'SHIFT'>('SHIFT');
  const [queueJoining, setQueueJoining] = useState(false);
  const [queueStatusMsg, setQueueStatusMsg] = useState<string | null>(null);
  const [seatConflictSuggestion, setSeatConflictSuggestion] = useState<any | null>(null);

  // Real-time STOMP / WebSocket & live polling hook for instant seat status updates
  useSeatMapUpdates(
    library?.id || id,
    activeShift?.id,
    useCallback((update) => {
      if (update.resourceType === 'SEAT') {
        setSeats((prev) =>
          prev.map((seat) =>
            seat.id === update.resourceId ? { ...seat, status: update.status } : seat
          )
        );
      }
    }, []),
    null
  );

  // Timer countdown
  useEffect(() => {
    if (!lockExpiresAt) { setSecondsLeft(null); return; }
    const tick = () => {
      const diff = Math.max(0, Math.floor((lockExpiresAt - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0) {
        setSeatLockToken(null);
        setLockExpiresAt(null);
        setSelectedSeat(null);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lockExpiresAt]);

  const computeBookingWindow = useCallback((
    dateOffset: number = bookingDateOffset,
    shiftOverride?: Shift | null,
    modeOverride?: 'PRESET' | 'CUSTOM' | 'SHIFT'
  ) => {
    const now = new Date();
    const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dateOffset);
    const yyyy = baseDate.getFullYear();
    const mm = String(baseDate.getMonth() + 1).padStart(2, '0');
    const dd = String(baseDate.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const libCat = (library?.libraryCategory || library?.library_category || 'INSTITUTE').toUpperCase();
    const isInst = libCat === 'INSTITUTE';
    const effectiveMode = isInst
      ? (modeOverride || instituteTimeMode)
      : (modeOverride || (timeMode === 'CUSTOM' ? 'CUSTOM' : 'SHIFT'));

    if (effectiveMode === 'CUSTOM') {
      let hh = 9;
      let min = 0;
      if (customStartTime && customStartTime.includes(':')) {
        const parts = customStartTime.split(':').map(Number);
        hh = isNaN(parts[0]) ? 9 : parts[0];
        min = isNaN(parts[1]) ? 0 : parts[1];
      } else if (dateOffset === 0) {
        const twoMinsAhead = new Date(now.getTime() + 2 * 60000);
        hh = twoMinsAhead.getHours();
        min = twoMinsAhead.getMinutes();
      }
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), hh, min, 0, 0);
      const dur = Math.min(360, isInst ? flexibleDurationMinutes : customDurationMinutes);
      const end = new Date(start.getTime() + dur * 60000);
      return {
        dateStr,
        startDate: start,
        endDate: end,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        durationMinutes: dur,
        isPastStart: dateOffset === 0 && start.getTime() < now.getTime() + 2 * 60000 - 30000,
        isPastEnd: end.getTime() <= now.getTime(),
      };
    }

    const shift = shiftOverride || activeShift || shifts[0];
    if (shift?.start_time && shift?.end_time) {
      const [sh, sm] = shift.start_time.split(':').map(Number);
      const [eh, em, es] = shift.end_time.split(':').map(Number);
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), sh || 0, sm || 0, 0, 0);
      let end = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), eh || 0, em || 0, es || 0, 0);
      if (end.getTime() <= start.getTime()) {
        end.setDate(end.getDate() + 1);
      } else if (eh === 23 && em === 59) {
        end = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 1, 0, 0, 0, 0);
      }
      const dur = Math.max(30, Math.round((end.getTime() - start.getTime()) / 60000));
      return {
        dateStr,
        startDate: start,
        endDate: end,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        durationMinutes: dur,
        isPastStart: false,
        isPastEnd: end.getTime() <= now.getTime(),
      };
    }

    const start = dateOffset === 0 ? now : new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 9, 0, 0, 0);
    const dur = isInst ? flexibleDurationMinutes : 360;
    const end = new Date(start.getTime() + dur * 60000);
    return {
      dateStr,
      startDate: start,
      endDate: end,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      durationMinutes: dur,
      isPastStart: false,
      isPastEnd: end.getTime() <= now.getTime(),
    };
  }, [bookingDateOffset, library, instituteTimeMode, timeMode, customStartTime, flexibleDurationMinutes, customDurationMinutes, activeShift, shifts]);

  // Fetch seats for chosen shift and selected date/time window from backend
  const fetchSeats = useCallback(async (shiftId: string, windowOverride?: { dateStr: string; startIso: string; endIso: string }) => {
    if (!id) return;
    try {
      const params = new URLSearchParams({ shiftId });
      if (windowOverride?.dateStr) params.set('date', windowOverride.dateStr);
      if (windowOverride?.startIso) params.set('startTime', windowOverride.startIso);
      if (windowOverride?.endIso) params.set('endTime', windowOverride.endIso);
      const { data } = await api.get(`/api/v1/libraries/${id}/seats?${params.toString()}`);
      const payload = data.data;
      if (payload.library) {
        setLibrary((prev) => ({
          ...prev,
          ...payload.library,
          name: payload.library.name || prev?.name,
          libraryCategory: payload.library.library_category || payload.library.libraryCategory || prev?.libraryCategory,
          library_category: payload.library.library_category || payload.library.libraryCategory || prev?.library_category,
          allowedEmailDomain: payload.library.allowed_email_domain || payload.library.allowedEmailDomain || prev?.allowedEmailDomain,
          allowed_email_domain: payload.library.allowed_email_domain || payload.library.allowedEmailDomain || prev?.allowed_email_domain,
          contact_number: payload.library.contact_number || prev?.contact_number,
          address: payload.library.address || prev?.address,
          isFree: payload.library.is_free ?? prev?.isFree,
          allowVisitorPasses: payload.library.allow_visitor_passes ?? payload.library.allowVisitorPasses ?? prev?.allowVisitorPasses,
          allow_visitor_passes: payload.library.allow_visitor_passes ?? payload.library.allowVisitorPasses ?? prev?.allow_visitor_passes,
        }));
      }
      if (payload.layout_objects || payload.layoutObjects) {
        setLayoutObjects(payload.layout_objects || payload.layoutObjects || []);
      }
      if (payload.seats && payload.seats.length > 0) {
        setSeats(payload.seats.map((s: any) => ({
          id: s.id,
          seatCode: s.seat_code || s.seatCode,
          row_idx: s.row_idx ?? s.rowIdx ?? 0,
          col_idx: s.col_idx ?? s.colIdx ?? 0,
          pos_x: (s.pos_x ?? s.posX) != null ? Number(s.pos_x ?? s.posX) : undefined,
          pos_y: (s.pos_y ?? s.posY) != null ? Number(s.pos_y ?? s.posY) : undefined,
          rotation_deg: (s.rotation_deg ?? s.rotationDeg) != null ? Number(s.rotation_deg ?? s.rotationDeg) : 0,
          zone_code: s.zone_code ?? s.zoneCode,
          status: s.status as SeatStatus,
          is_girls_only: s.is_girls_only ?? s.isGirlsOnly,
          is_sofa: s.is_sofa ?? s.isSofa,
          is_free: s.is_free ?? s.isFree,
          has_power_socket: s.has_power_socket ?? s.hasPowerSocket,
          seat_type: s.seat_type ?? s.seatType,
          custom_type_name: s.custom_type_name ?? s.customTypeName,
          custom_type_icon: s.custom_type_icon ?? s.customTypeIcon,
        })));
      }
    } catch (e: any) {
      console.warn('Could not load real seats layout for library:', e);
    }
  }, [id]);

  // Fetch real-time available seat counts for all shifts for selected date
  const fetchShiftFreeCounts = useCallback(async (shiftList: Shift[], dateOffsetVal: number = bookingDateOffset) => {
    if (!id || shiftList.length === 0) return;
    const now = new Date();
    const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dateOffsetVal);
    const dateStr = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, '0')}-${String(baseDate.getDate()).padStart(2, '0')}`;
    const counts: Record<string, number> = {};
    await Promise.allSettled(
      shiftList.map(async (s) => {
        try {
          const { data } = await api.get(`/api/v1/libraries/${id}/seats?shiftId=${s.id}&date=${dateStr}`);
          const seats: any[] = data?.data?.seats || [];
          counts[s.id] = seats.filter((seat: any) => seat.status === 'AVAILABLE').length;
        } catch { counts[s.id] = 0; }
      })
    );
    setShiftFreeSeats(counts);
  }, [id, bookingDateOffset]);

  // Fetch library photos
  useEffect(() => {
    if (!id) return;
    api.get(`/api/v1/libraries/${id}/photos`)
      .then(({ data }) => {
        if (data?.data && Array.isArray(data.data) && data.data.length > 0) {
          setLibraryPhotos(data.data);
        }
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);

    // 1. Fetch real library details
    api.get(`/api/v1/libraries/${id}`)
      .then(({ data }) => {
        let libData = data.data;
        if (Array.isArray(libData)) {
          libData = libData[0];
        }
        if (libData) {
          const isLibFree = Boolean(libData.is_free);
          const cat = libData.library_category || libData.libraryCategory || 'INSTITUTE';
          const domain = libData.allowed_email_domain || libData.allowedEmailDomain || 'iitbhilai.ac.in';
          
          setLibrary({
            ...libData,
            name: libData.name || 'IIT Bhilai',
            libraryCategory: cat,
            library_category: cat,
            allowedEmailDomain: domain,
            allowed_email_domain: domain,
            contact_number: libData.contact_number || '+91 98765 43210',
            address: libData.address || `${libData.locality || ''}, ${libData.city || ''}`,
            isFree: isLibFree,
          });
          
          const rawShifts: Shift[] = libData.shifts ?? [];
          let formattedShifts: Shift[] = [];

          if (rawShifts.length > 0) {
            formattedShifts = rawShifts.map((s) => ({
              ...s,
              daily_price: isLibFree ? 0 : Number(s.daily_price || libData.base_desk_price_daily || 0),
              monthly_price: isLibFree ? 0 : Number(s.monthly_price || libData.base_desk_price_monthly || 0),
            }));
          } else {
            const mPrice = isLibFree ? 0 : Number(libData.base_desk_price_monthly || 800);
            const dPrice = isLibFree ? 0 : Number(libData.base_desk_price_daily || Math.round(mPrice / 30));

            formattedShifts = [
              { id: 'shift-morning', shift_name: 'Morning Shift', start_time: '06:00:00', end_time: '12:00:00', daily_price: dPrice, monthly_price: mPrice },
              { id: 'shift-afternoon', shift_name: 'Afternoon Shift', start_time: '12:00:00', end_time: '18:00:00', daily_price: dPrice, monthly_price: mPrice },
              { id: 'shift-evening', shift_name: 'Evening Shift', start_time: '18:00:00', end_time: '00:00:00', daily_price: dPrice, monthly_price: mPrice },
              { id: 'shift-night', shift_name: 'Night Shift', start_time: '00:00:00', end_time: '06:00:00', daily_price: dPrice, monthly_price: mPrice },
            ];
          }

          setShifts(formattedShifts);
          const now = new Date();
          const nonEndedShift = formattedShifts.find((s) => {
            if (!s.start_time || !s.end_time) return true;
            const [sh, sm] = s.start_time.split(':').map(Number);
            const [eh, em, es] = s.end_time.split(':').map(Number);
            const st = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh || 0, sm || 0, 0, 0);
            const en = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eh || 0, em || 0, es || 0, 0);
            if (en <= st) en.setDate(en.getDate() + 1);
            return en > now;
          });
          const initialShift = nonEndedShift || (formattedShifts.length > 0 ? formattedShifts[0] : DEFAULT_SHIFTS[0]);
          setActiveShift(initialShift);
          if (initialShift) {
            fetchSeats(initialShift.id);
          }
          // Fetch free counts for all shifts in parallel
          fetchShiftFreeCounts(formattedShifts, 0);
        }
      })
      .catch((err) => {
        console.warn('Using fallback library details:', err);
      })
      .finally(() => setLoading(false));
  }, [id, fetchSeats, fetchShiftFreeCounts]);

  // Automatically refresh seat availability whenever selected date, shift, or custom time slot changes
  useEffect(() => {
    if (!id || shifts.length === 0 || !activeShift?.id) return;
    const win = computeBookingWindow();
    fetchSeats(activeShift.id, { dateStr: win.dateStr, startIso: win.startIso, endIso: win.endIso });
    fetchShiftFreeCounts(shifts, bookingDateOffset);
  }, [
    id,
    shifts,
    activeShift?.id,
    bookingDateOffset,
    instituteTimeMode,
    timeMode,
    customStartTime,
    flexibleDurationMinutes,
    customDurationMinutes,
    computeBookingWindow,
    fetchSeats,
    fetchShiftFreeCounts,
  ]);

  // Render real database seats matching owner's layout map identically
  const displayedSeats = useMemo(() => {
    if (seats && seats.length > 0) {
      return [...seats].sort((a, b) => {
        if (a.row_idx != null && b.row_idx != null && a.row_idx !== b.row_idx) {
          return a.row_idx - b.row_idx;
        }
        return a.seatCode.localeCompare(b.seatCode, undefined, { numeric: true });
      });
    }

    // Fallback while loading (matching owner layout: 6 columns per row)
    const totalCount = library?.total_seats && library.total_seats > 0 ? library.total_seats : 30;
    const generated: Seat[] = [];
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'P'];
    const colsPerRow = 6;
    let seatNum = 0;

    for (let rIdx = 0; rIdx < rows.length && seatNum < totalCount; rIdx++) {
      for (let col = 0; col < colsPerRow && seatNum < totalCount; col++) {
        seatNum++;
        const seatCode = `${rows[rIdx]}${col + 1}`;
        generated.push({
          id: `00000000-0000-0000-0000-${String(seatNum).padStart(12, '0')}`,
          seatCode,
          row_idx: rIdx,
          col_idx: col,
          status: 'AVAILABLE',
          is_girls_only: false,
          is_sofa: false,
          is_free: Boolean(library?.isFree || library?.is_free),
          has_power_socket: true,
          seat_type: 'DESK',
        });
      }
    }
    return generated;
  }, [seats, library]);

  // Enhanced In-Modal Guest Auth Handshake State
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [guestStep, setGuestStep] = useState<'EMAIL' | 'LOGIN' | 'SIGNUP'>('EMAIL');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPassword, setGuestPassword] = useState('');
  const [guestFullName, setGuestFullName] = useState('');
  const [guestGender, setGuestGender] = useState<'FEMALE' | 'MALE' | 'OTHER'>('FEMALE');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestChecking, setGuestChecking] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);

  // Check Guest Email & Route to In-Modal Login or Signup Handshake
  const handleGuestEmailCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestEmail.trim()) return;
    setGuestChecking(true);
    setGuestError(null);

    try {
      const { data } = await api.post('/api/v1/auth/check-email', { email: guestEmail.trim() });
      const isRegistered = data?.data?.isRegistered ?? false;
      if (isRegistered) {
        setGuestStep('LOGIN');
      } else {
        setGuestStep('SIGNUP');
      }
    } catch (err: any) {
      setGuestError('Could not verify email address. Please try again.');
    } finally {
      setGuestChecking(false);
    }
  };

  const handleGuestLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestPassword.trim()) return;
    setGuestChecking(true);
    setGuestError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: guestEmail.trim(),
        password: guestPassword.trim(),
      });
      if (error) throw error;
      if (data?.session) {
        setShowGuestModal(false);
        // Automatically continue checkout with logged in user!
        if (selectedSeat) {
          handleCheckout();
        }
      }
    } catch (err: any) {
      setGuestError(err.message || 'Invalid email or password.');
    } finally {
      setGuestChecking(false);
    }
  };

  const handleGuestSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestPassword.trim() || !guestFullName.trim()) return;
    setGuestChecking(true);
    setGuestError(null);

    try {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: guestEmail.trim(),
        password: guestPassword.trim(),
        options: {
          data: {
            full_name: guestFullName.trim(),
            gender: guestGender,
            role: 'STUDENT',
          }
        }
      });
      if (signUpErr) throw signUpErr;

      // If no session yet (email not auto-confirmed), sign in explicitly to get one
      let activeSession = signUpData?.session;
      if (!activeSession) {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: guestEmail.trim(),
          password: guestPassword.trim(),
        });
        if (signInErr) throw signInErr;
        activeSession = signInData?.session ?? null;
      }

      if (!activeSession) {
        setGuestError('Account created! Please check your email to confirm, then sign in to complete booking.');
        setGuestChecking(false);
        return;
      }

      // Register profile with Spring Boot backend using the fresh session token
      try {
        await api.post('/api/v1/auth/register', {
          fullName: guestFullName.trim(),
          role: 'STUDENT',
          phone: guestPhone.trim(),
        });
      } catch (_) {}

      setShowGuestModal(false);
      // Automatically continue checkout with the now-authenticated session
      if (selectedSeat) {
        handleCheckout();
      }
    } catch (err: any) {
      setGuestError(err.message || 'Could not create account.');
    } finally {
      setGuestChecking(false);
    }
  };

  // Institute Student Verification State
  const [showInstituteModal, setShowInstituteModal] = useState(false);
  const [instituteModalStep, setInstituteModalStep] = useState<'CONFIRM_RETURNING' | 'LOOKUP' | 'CASE_A' | 'CASE_B'>('LOOKUP');
  const [lookupIdInput, setLookupIdInput] = useState('');
  const [idLookupLoading, setIdLookupLoading] = useState(false);
  const [rosterInfo, setRosterInfo] = useState<{ isListed: boolean; isClaimed: boolean; studentName?: string; contactNumber?: string; email?: string } | null>(null);
  const [savedProfile, setSavedProfile] = useState<any>(null);

  const [instituteForm, setInstituteForm] = useState({
    collegeEmail: '',
    collegeIdNumber: '',
    fullName: '',
    phone: '',
    studentAge: 20,
    degreeProgram: '',
    branchDepartment: '',
    gender: 'FEMALE' as 'FEMALE' | 'MALE' | 'OTHER',
  });
  const [instituteError, setInstituteError] = useState<string | null>(null);

  // Seat selection with Guest Auth Gate & Backend Generalized Redis Lock
  const handleSeatSelect = useCallback(async (seat: Seat) => {
    // 1. Guest Check: Must be logged in as student
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setSelectedSeat(seat);
      setShowGuestModal(true);
      return;
    }

    if (seat.allocation_type === 'RESERVED') {
      alert(`🔒 Dedicated Monthly Seat:\n\nDesk ${seat.seatCode} is dedicated to a monthly subscriber and cannot be self-booked for flexible hourly/daily slots. Please select a NON_RESERVED desk or contact the library owner.`);
      return;
    }

    if (seat.status !== 'AVAILABLE') {
      const win = computeBookingWindow();
      try {
        const { data } = await api.post(`/api/v1/libraries/${id}/seat-conflict-suggestions`, {
          seatId: seat.id,
          startTime: win.startIso,
          endTime: win.endIso,
        });
        if (data?.success && data.data) {
          setSeatConflictSuggestion(data.data);
        }
      } catch (_) {}
      return;
    }
    setSeatConflictSuggestion(null);

    if (seat.is_girls_only) {
      const currentGender = (instituteForm.gender || 'FEMALE').toUpperCase();
      if (currentGender === 'MALE') {
        alert(
          `🚫 Girls Safety Section Desk:\n\nDesk ${seat.seatCode} is located in the Girls Safety Section and is strictly reserved for female students.\n\nYour profile gender is currently registered as MALE (♂). Please choose an unreserved general study desk.`
        );
        return;
      }
      const confirmFemale = window.confirm(
        `♀️ Girls-Only Reserved Seat:\n\nSeat ${seat.seatCode} is located in the Girls Safety Section and is strictly reserved for female students.\n\nPlease click OK to confirm you are booking for a female student.`
      );
      if (!confirmFemale) return;
    }

    const win = computeBookingWindow();
    const isCustomMode = (library?.libraryCategory || library?.library_category || 'INSTITUTE').toUpperCase() === 'INSTITUTE'
      ? instituteTimeMode === 'CUSTOM'
      : timeMode === 'CUSTOM';
    if (win.isPastEnd || (isCustomMode && win.isPastStart)) {
      alert('⏰ Selected time slot is in the past. Please pick an upcoming start time or tomorrow.');
      return;
    }

    // Release old lock if switching
    if (selectedSeat && selectedSeat.id !== seat.id && seatLockToken) {
      try {
        await api.post('/api/v1/resources/release', {
          resourceType: 'SEAT',
          resourceId: selectedSeat.id,
          lockToken: seatLockToken
        });
      } catch (_) {}
    }

    setSelectedSeat(seat);

    // Call Redis generalized lock engine with slot window validation
    try {
      const { data } = await api.post('/api/v1/resources/lock', {
        resourceType: 'SEAT',
        resourceId: seat.id,
        libraryId: id,
        shiftId: activeShift?.id || shifts[0]?.id || '11111111-1111-1111-1111-111111111111',
        startTime: win.startIso,
        endTime: win.endIso,
        durationMinutes: win.durationMinutes,
      });
      if (data?.data?.lockToken) {
        setSeatLockToken(data.data.lockToken);
        setLockExpiresAt(data.data.expiresAt);
      }
    } catch (err: any) {
      const backendMsg = err?.response?.data?.message || err?.response?.data?.error;
      if (err?.response?.status === 409) {
        alert(backendMsg || '⚡ That seat was just reserved by another student! Please pick another.');
        setSelectedSeat(null);
      } else if (backendMsg) {
        alert(`⚠️ ${backendMsg}`);
        setSelectedSeat(null);
      } else {
        // Fallback demo lock for offline/local evaluation only
        setSeatLockToken(`mock-lock-${seat.id}`);
        setLockExpiresAt(Date.now() + 7 * 60 * 1000);
      }
    }
  }, [activeShift, selectedSeat, seatLockToken, id, navigate, computeBookingWindow, library, instituteTimeMode, timeMode, shifts, instituteForm.gender]);

  const handleIdLookup = async (idToSearch?: string) => {
    const searchId = (idToSearch || lookupIdInput || instituteForm.collegeIdNumber).trim();
    if (!searchId) {
      setInstituteError('Please enter your Institute Student ID Number.');
      return;
    }
    setIdLookupLoading(true);
    setInstituteError(null);
    try {
      const { data } = await api.get(`/api/v1/libraries/${id}/check-id?idNumber=${encodeURIComponent(searchId)}`);
      const result = data?.data || { isListed: false, isClaimed: false };
      setRosterInfo(result);
      setInstituteForm(prev => ({
        ...prev,
        collegeIdNumber: searchId,
        collegeEmail: result.email || prev.collegeEmail,
        fullName: result.studentName || prev.fullName,
        phone: result.contactNumber || prev.phone,
      }));
      if (result.isListed) {
        setInstituteModalStep('CASE_A');
      } else {
        setInstituteModalStep('CASE_B');
      }
    } catch (err: any) {
      setRosterInfo({ isListed: false, isClaimed: false });
      setInstituteForm(prev => ({ ...prev, collegeIdNumber: searchId }));
      setInstituteModalStep('CASE_B');
    } finally {
      setIdLookupLoading(false);
    }
  };

  const handleJoinSeatQueue = async () => {
    if (!id) return;
    setQueueJoining(true);
    setQueueStatusMsg(null);
    try {
      const { data } = await api.post(`/api/v1/libraries/${id}/queue`, {
        libraryId: id,
        seatPreference: 'ANY',
        minDurationMinutes: flexibleDurationMinutes
      });
      if (data.success) {
        setQueueStatusMsg(`🎉 You are #${data.data?.queuePosition || 1} in the seat queue! We will alert you via WhatsApp/Push notification as soon as a desk opens.`);
      } else {
        setQueueStatusMsg(data.message || 'Joined queue successfully.');
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Joined seat queue! We will notify you as soon as a desk opens.';
      setQueueStatusMsg(`🔔 ${msg}`);
    } finally {
      setQueueJoining(false);
    }
  };

  // Derive live active slot information (date + shift or custom slot)
  const getSelectedSlotInfo = useCallback(() => {
    const libCat = (library?.libraryCategory || library?.library_category || 'INSTITUTE').toUpperCase();
    const isInst = libCat === 'INSTITUTE';
    const isFree = isInst || Number(activeShift?.daily_price ?? 0) === 0 || Boolean(library?.isFree);
    const win = computeBookingWindow();

    const startFormatted = win.startDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
    const endFormatted = win.endDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
    const durHours = Math.floor(win.durationMinutes / 60);
    const durMins = win.durationMinutes % 60;
    const durLabel = durHours > 0 ? `${durHours}h${durMins > 0 ? ` ${durMins}m` : ''}` : `${durMins}m`;

    const isCustom = isInst ? instituteTimeMode === 'CUSTOM' : timeMode === 'CUSTOM';
    return {
      slotLabel: isCustom ? 'Custom Time Slot' : 'Academic Shift',
      slotName: isCustom
        ? `Custom Slot (${durLabel})`
        : (activeShift?.shift_name || (activeShift as any)?.shiftName || 'Standard Shift'),
      timing: `${startFormatted} – ${endFormatted} (${durLabel})`,
      timingShort: `${startFormatted} – ${endFormatted}`,
      price: isFree ? '100% FREE' : `₹${activeShift?.daily_price || 0}`,
      isFree,
      durationMinutes: win.durationMinutes,
    };
  }, [library, instituteTimeMode, timeMode, activeShift, computeBookingWindow]);

  // Government Library Verification State (Aadhaar / Voter ID)
  const [showGovtModal, setShowGovtModal] = useState(false);
  const [govtForm, setGovtForm] = useState({
    fullName: '',
    aadhaarLast4: '',
    voterIdNumber: '',
    city: '',
    targetExam: 'UPSC',
  });
  const [govtError, setGovtError] = useState<string | null>(null);

  const [isReturningStudent, setIsReturningStudent] = useState(false);

  // Student Grievance & Feedback Desk State
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState<string>('AC_COOLING');
  const [complaintPriority, setComplaintPriority] = useState<string>('NORMAL');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [complaintIsAnonymous, setComplaintIsAnonymous] = useState(false);
  const [complaintSubmitting, setComplaintSubmitting] = useState(false);
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);
  const [studentComplaints, setStudentComplaints] = useState<any[]>([]);

  const fetchStudentComplaints = useCallback(async () => {
    if (!id) return;
    try {
      const { data } = await api.get('/api/v1/students/me/complaints');
      if (data?.success && Array.isArray(data.data)) {
        setStudentComplaints(data.data.filter((c: any) => c.library_id === id));
      }
    } catch (_) {}
  }, [id]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintDescription.trim() || !id) return;
    setComplaintSubmitting(true);
    setComplaintMsg(null);
    try {
      const { data } = await api.post('/api/v1/complaints', {
        libraryId: id,
        category: complaintCategory,
        priority: complaintPriority,
        description: complaintDescription.trim(),
        isAnonymous: complaintIsAnonymous,
        scope: 'LIBRARY_SPECIFIC'
      });
      if (data?.success) {
        setComplaintMsg('🎉 Complaint submitted! Ticket Code: ' + (data.data?.ticketCode || 'TKT-OK'));
        setComplaintDescription('');
        fetchStudentComplaints();
        setTimeout(() => setComplaintMsg(null), 4000);
      } else {
        setComplaintMsg(data?.message || 'Error submitting complaint.');
      }
    } catch (err: any) {
      setComplaintMsg(err.response?.data?.message || 'Could not submit complaint. Please try again.');
    } finally {
      setComplaintSubmitting(false);
    }
  };

  // Visitor Pass / Circulation Visit Modal State
  const [showVisitorModal, setShowVisitorModal] = useState(false);
  const [visitorPurpose, setVisitorPurpose] = useState('CIRCULATION');
  const [visitorNotes, setVisitorNotes] = useState('');
  const [privateVisitorName, setPrivateVisitorName] = useState('');
  const [privateVisitorContact, setPrivateVisitorContact] = useState('');
  const [privateVisitorEmail, setPrivateVisitorEmail] = useState('');
  const [visitorLoading, setVisitorLoading] = useState(false);
  const [visitorPassResult, setVisitorPassResult] = useState<any | null>(null);

  const handleBookVisitorPass = async () => {
    if (!id) return;
    const libCat = (library?.libraryCategory || library?.library_category || 'PRIVATE').toUpperCase();
    
    // For Private libraries, allow unauthenticated visitor leads
    if (libCat === 'PRIVATE') {
      if (!privateVisitorName.trim() || !privateVisitorContact.trim() || !privateVisitorEmail.trim()) {
        alert('Please fill in all details.');
        return;
      }
      setVisitorLoading(true);
      setVisitorPassResult(null);
      try {
        const { data } = await api.post(`/api/v1/libraries/${id}/private-visitor-leads`, {
          name: privateVisitorName,
          contact: privateVisitorContact,
          email: privateVisitorEmail,
          purpose: visitorPurpose
        });
        if (data?.success) {
          setVisitorPassResult(data.data || { message: 'Details saved for advertisement!', status: 'SAVED', timeLimitMinutes: 0 });
        } else {
          alert(data?.message || 'Failed to submit details.');
        }
      } catch (err: any) {
        alert(err.response?.data?.message || 'Error submitting details.');
      } finally {
        setVisitorLoading(false);
      }
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setShowGuestModal(true);
      return;
    }
    setVisitorLoading(true);
    setVisitorPassResult(null);
    try {
      const { data } = await api.post(`/api/v1/students/me/libraries/${id}/visitor-passes`, {
        purpose: visitorPurpose,
        notes: visitorNotes
      });
      if (data?.success) {
        setVisitorPassResult(data.data);
      } else {
        alert(data?.message || 'Failed to request visitor pass.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error submitting visitor pass request.');
    } finally {
      setVisitorLoading(false);
    }
  };

  // Pre-fill saved Institute/Govt details if student already filled them before (IRCTC Saved Passenger Identity Model)
  useEffect(() => {
    if (!id) return;
    fetchStudentComplaints();
    api.get(`/api/v1/student/library-profile?libraryId=${id}`)
      .then(({ data }) => {
        if (data?.success && data?.data && (data.data.id || data.data.institute_id_number)) {
          const prof = data.data;
          setSavedProfile(prof);
          setIsReturningStudent(true);
          if (prof.institute_email || prof.institute_id_number) {
            setInstituteForm(prev => ({
              ...prev,
              collegeEmail: prof.institute_email || prev.collegeEmail,
              collegeIdNumber: (prof.institute_id_number && prof.institute_id_number !== 'IITB-2026-CS101') ? prof.institute_id_number : prev.collegeIdNumber,
              branchDepartment: prof.branch || prev.branchDepartment,
              degreeProgram: prof.year || prev.degreeProgram,
              fullName: prof.full_name || prev.fullName,
              phone: prof.phone_number || prev.phone,
              gender: prof.gender || prev.gender,
            }));
          }
          if (prof.govt_id_type || prof.govt_id_last4) {
            setGovtForm(prev => ({
              ...prev,
              aadhaarLast4: prof.govt_id_last4 || prev.aadhaarLast4,
            }));
          }
          if (prof.masked_aadhaar || prof.masked_pan || prof.target_exam || prof.custom_identity_fields || prof.full_name || prof.phone_number) {
            setDynamicKycForm(prev => ({
              ...prev,
              fullName: prof.full_name || prev.fullName,
              phoneNumber: prof.phone_number || prev.phoneNumber,
              aadhaarLast4: prof.masked_aadhaar ? prof.masked_aadhaar.replace(/\D/g, '').slice(-4) : prev.aadhaarLast4,
              panMasked: prof.masked_pan || prev.panMasked,
              targetExam: prof.target_exam || prev.targetExam,
              collegeName: prof.branch || prev.collegeName,
              customFields: (typeof prof.custom_identity_fields === 'object' && prof.custom_identity_fields) ? prof.custom_identity_fields : prev.customFields
            }));
          }
        }
      })
      .catch(() => {});

    // Fetch dynamic identity requirements configured by this library
    api.get(`/api/v1/libraries/${id}/identity-requirements`)
      .then(({ data }) => {
        if (data?.success && data?.data) {
          const cfg = data.data;
          setIdentityRequirements({
            fastPathZeroFields: Boolean(cfg.fastPathZeroFields ?? cfg.fast_path_zero_fields ?? true),
            requirePhoneVerified: Boolean(cfg.requirePhoneVerified ?? cfg.require_phone_verified ?? true),
            requireAadhaarLast4: Boolean(cfg.requireAadhaarLast4 ?? cfg.require_aadhaar_last4 ?? false),
            requirePanMasked: Boolean(cfg.requirePanMasked ?? cfg.require_pan_masked ?? false),
            requireTargetExam: Boolean(cfg.requireTargetExam ?? cfg.require_target_exam ?? false),
            requireCollegeName: Boolean(cfg.requireCollegeName ?? cfg.require_college_name ?? false),
            customFields: Array.isArray(cfg.customFields || cfg.custom_fields)
              ? (cfg.customFields || cfg.custom_fields)
              : []
          });
        }
      })
      .catch(() => {});

    // Fetch Supabase session user metadata for gender and email
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const metaGender = (session.user.user_metadata?.gender || '').toUpperCase();
        if (metaGender === 'MALE' || metaGender === 'FEMALE' || metaGender === 'OTHER') {
          setInstituteForm(prev => ({ ...prev, gender: metaGender as any }));
        }
        if (session.user.user_metadata?.full_name) {
          setDynamicKycForm(prev => ({ ...prev, fullName: prev.fullName || session.user.user_metadata.full_name }));
        }
        if (session.user.phone) {
          setDynamicKycForm(prev => ({ ...prev, phoneNumber: prev.phoneNumber || session.user.phone || '' }));
        }
      }
    });

    try {
      const saved = localStorage.getItem('student_institute_info_global') || localStorage.getItem(`student_institute_info_${id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed) {
          setInstituteForm((prev) => ({ ...prev, ...parsed }));
        }
      }
      const savedGovt = localStorage.getItem('student_govt_info_global');
      if (savedGovt) {
        const parsedGovt = JSON.parse(savedGovt);
        if (parsedGovt) setGovtForm((prev) => ({ ...prev, ...parsedGovt }));
      }
      const savedKyc = localStorage.getItem(`student_kyc_info_${id}`);
      if (savedKyc) {
        const parsedKyc = JSON.parse(savedKyc);
        if (parsedKyc) setDynamicKycForm((prev) => ({ ...prev, ...parsedKyc }));
      }
    } catch (e) {}
  }, [id]);


  // Checkout Direct Reservation
  const handleCheckout = useCallback(async (overrides?: any) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setShowGuestModal(true);
      return;
    }

    if (!selectedSeat) {
      alert('Please click on a cabin seat (e.g. A1, A2, B1...) to select it first.');
      return;
    }

    const libCat = (library?.libraryCategory || library?.library_category || 'PRIVATE').toUpperCase();
    const isInstitute = libCat === 'INSTITUTE';
    const isGovernment = libCat === 'GOVERNMENT';

    // ── GIRLS-ONLY SEAT CHECK: Block Male users
    if (selectedSeat?.is_girls_only && (overrides?.gender || instituteForm.gender || '').toUpperCase() === 'MALE') {
      alert('🚫 Girls Safety Section Desk:\n\nCannot reserve a Girls Safety Section desk for a Male student profile. Please select an unreserved general desk.');
      return;
    }

    // ── INSTITUTE: Require college email + student ID with domain matching
    const emailToUse = overrides?.collegeEmail || instituteForm.collegeEmail;
    const idToUse = overrides?.collegeIdNumber || instituteForm.collegeIdNumber;
    const domainToMatch = library?.allowedEmailDomain || library?.allowed_email_domain || '';
    const cleanAllowed = domainToMatch.replace('@', '').toLowerCase().trim();

    if (isInstitute) {
      // If student has a verified/claimed profile for this library and overrides haven't been submitted yet, show 1-Click Returning Modal!
      if (!overrides && (savedProfile?.is_claimed || (savedProfile?.institute_email && savedProfile?.institute_id_number))) {
        setInstituteModalStep('CONFIRM_RETURNING');
        setShowInstituteModal(true);
        setCheckoutLoading(false);
        return;
      }

      const emailDomain = (emailToUse || '').substring((emailToUse || '').indexOf('@') + 1).toLowerCase().trim();

      if (!emailToUse || !idToUse || (cleanAllowed && emailDomain !== cleanAllowed && !emailDomain.endsWith('.' + cleanAllowed))) {
        if (cleanAllowed && emailDomain && emailDomain !== cleanAllowed && !emailDomain.endsWith('.' + cleanAllowed)) {
          setInstituteError(
            `⚠️ Email Domain Verification Failed: This campus library requires a valid @${cleanAllowed} college email address (e.g. student@${cleanAllowed}). Your entry "${emailToUse}" is not allowed.`
          );
        } else {
          setInstituteError('College Email and Student ID are mandatory for Institute library booking.');
        }
        if (!overrides) {
          if (savedProfile?.institute_id_number) {
            setInstituteModalStep('CONFIRM_RETURNING');
          } else {
            setInstituteModalStep('LOOKUP');
          }
        }
        setShowInstituteModal(true);
        setCheckoutLoading(false);
        return;
      }
    }

    if (isInstitute && emailToUse && idToUse) {
      try {
        const toSave = {
          collegeEmail: emailToUse,
          collegeIdNumber: idToUse,
          studentAge: overrides?.studentAge || instituteForm.studentAge,
          degreeProgram: overrides?.degreeProgram || instituteForm.degreeProgram,
          branchDepartment: overrides?.branchDepartment || instituteForm.branchDepartment,
          gender: overrides?.gender || instituteForm.gender,
        };
        localStorage.setItem('student_institute_info_global', JSON.stringify(toSave));
        localStorage.setItem(`student_institute_info_${id}`, JSON.stringify(toSave));
        
        api.post('/api/v1/student/library-profile', {
          libraryId: id,
          libraryCategory: 'INSTITUTE',
          instituteEmail: emailToUse,
          instituteIdNumber: idToUse,
          branch: overrides?.branchDepartment || instituteForm.branchDepartment,
          year: overrides?.degreeProgram || instituteForm.degreeProgram,
          gender: overrides?.gender || instituteForm.gender,
        }).catch(() => {});
      } catch (e) {}
    }

    // ── GOVERNMENT & PRIVATE: Dynamic KYC Requirements vs Zero-Fields Fast Path
    let dynamicName = overrides?.fullName || dynamicKycForm.fullName || govtForm.fullName || session?.user?.user_metadata?.full_name || '';
    let dynamicPhone = overrides?.phoneNumber || dynamicKycForm.phoneNumber || session?.user?.phone || '';
    let dynamicAadhaar = overrides?.aadhaarLast4 || dynamicKycForm.aadhaarLast4 || govtForm.aadhaarLast4 || (savedProfile?.masked_aadhaar ? savedProfile.masked_aadhaar.replace(/\D/g, '').slice(-4) : '');
    let dynamicPan = overrides?.panMasked || dynamicKycForm.panMasked || savedProfile?.masked_pan || '';
    let dynamicExam = overrides?.targetExam || dynamicKycForm.targetExam || govtForm.targetExam || savedProfile?.target_exam || '';
    let dynamicCollege = overrides?.collegeName || dynamicKycForm.collegeName || savedProfile?.branch || '';
    let dynamicCustom = overrides?.customFields || dynamicKycForm.customFields || savedProfile?.custom_identity_fields || {};

    if (!isInstitute) {
      const isFastPath = identityRequirements
        ? (identityRequirements.fastPathZeroFields !== false && !identityRequirements.requireAadhaarLast4 && !identityRequirements.requirePanMasked && !identityRequirements.requireTargetExam && !identityRequirements.requireCollegeName && (!identityRequirements.customFields || identityRequirements.customFields.length === 0))
        : !isGovernment;

      if (!isFastPath) {
        const reqAadhaar = Boolean(identityRequirements?.requireAadhaarLast4 || (isGovernment && !identityRequirements));
        const reqPan = Boolean(identityRequirements?.requirePanMasked);
        const reqExam = Boolean(identityRequirements?.requireTargetExam || (isGovernment && !identityRequirements));
        const reqCollege = Boolean(identityRequirements?.requireCollegeName);
        const reqCustom = identityRequirements?.customFields || [];

        const isMissingAadhaar = reqAadhaar && (!dynamicAadhaar || dynamicAadhaar.length !== 4);
        const isMissingPan = reqPan && !dynamicPan.trim();
        const isMissingExam = reqExam && !dynamicExam.trim();
        const isMissingCollege = reqCollege && !dynamicCollege.trim();
        const isMissingCustom = reqCustom.some(f => f.required && (!dynamicCustom || !dynamicCustom[f.name]));

        if (isMissingAadhaar || isMissingPan || isMissingExam || isMissingCollege || isMissingCustom) {
          setShowDynamicKycModal(true);
          return;
        }

        try {
          const toSave = {
            fullName: dynamicName,
            phoneNumber: dynamicPhone,
            aadhaarLast4: dynamicAadhaar,
            panMasked: dynamicPan,
            targetExam: dynamicExam,
            collegeName: dynamicCollege,
            customFields: dynamicCustom
          };
          localStorage.setItem(`student_kyc_info_${id}`, JSON.stringify(toSave));
          if (isGovernment) {
            localStorage.setItem('student_govt_info_global', JSON.stringify({
              fullName: dynamicName,
              aadhaarLast4: dynamicAadhaar,
              targetExam: dynamicExam
            }));
          }
        } catch (e) {}
      }
    }

    const win = computeBookingWindow();
    const isCustomMode = isInstitute ? instituteTimeMode === 'CUSTOM' : timeMode === 'CUSTOM';
    if (win.isPastEnd || (isCustomMode && win.isPastStart)) {
      alert('⏰ Selected time slot has already passed. Please choose an upcoming time slot or future date.');
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError(null);

    const isFree = Number(activeShift?.daily_price) === 0 || library?.isFree;
    const paymentNonce = isFree ? 'FREE_PASS' : `test-nonce-${Date.now()}`;

    // Auto-acquire lock token if missing
    let tokenToUse = seatLockToken;
    if (!tokenToUse && selectedSeat) {
      try {
        const { data: lockRes } = await api.post('/api/v1/resources/lock', {
          resourceType: 'SEAT',
          resourceId: selectedSeat.id,
          libraryId: id,
          shiftId: activeShift?.id || shifts[0]?.id || '1e863b8f-af00-44bf-9f16-81a0a977dcf0',
          startTime: win.startIso,
          endTime: win.endIso,
          durationMinutes: win.durationMinutes,
        });
        tokenToUse = lockRes?.data?.lockToken;
      } catch (lockErr: any) {
        const msg = lockErr?.response?.data?.message || lockErr?.response?.data?.error;
        if (msg) {
          alert(`⚠️ ${msg}`);
          setCheckoutLoading(false);
          return;
        }
      }
    }

    try {
      const { data } = await api.post('/api/v1/bookings/checkout', {
        seatLockToken: tokenToUse || `token-${selectedSeat.id}`,
        seatId: selectedSeat.id,
        shiftId: activeShift?.id || shifts[0]?.id || '1e863b8f-af00-44bf-9f16-81a0a977dcf0',
        libraryId: id,
        passType: 'DAILY',
        paymentNonce,
        startTime: win.startIso,
        durationMinutes: win.durationMinutes,
        customStartTime: isCustomMode && customStartTime ? customStartTime : undefined,
        gender: overrides?.gender || instituteForm.gender,
        // Institute-specific
        collegeEmail: isInstitute ? (emailToUse || undefined) : undefined,
        collegeIdNumber: isInstitute ? (idToUse || undefined) : undefined,
        studentAge: overrides?.studentAge || instituteForm.studentAge,
        degreeProgram: overrides?.degreeProgram || instituteForm.degreeProgram,
        branchDepartment: overrides?.branchDepartment || instituteForm.branchDepartment,
        // Dynamic KYC & Govt fields
        govtName: dynamicName || undefined,
        phoneNumber: dynamicPhone || undefined,
        aadhaarLast4: dynamicAadhaar || undefined,
        panMasked: dynamicPan || undefined,
        targetExam: dynamicExam || undefined,
        customFields: dynamicCustom && Object.keys(dynamicCustom).length > 0 ? dynamicCustom : undefined,
      });

      if (data?.data?.bookingId) {
        navigate(`/booking/${data.data.bookingId}/confirmed`);
        return;
      }
      // If backend returned success=false with message or error, display it
      if (data && !data.success) {
        const errorMsg = data.error || data.message || 'Checkout failed';
        setCheckoutError(errorMsg);
        if (isInstitute && (errorMsg.toLowerCase().includes('domain') || errorMsg.toLowerCase().includes('email') || errorMsg.toLowerCase().includes('college'))) {
          setInstituteError(`⚠️ ${errorMsg}`);
          setShowInstituteModal(true);
        } else {
          alert(`⚠️ Booking Error: ${errorMsg}`);
        }
        return;
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Error completing checkout';
      console.error('Backend checkout error:', errMsg);
      setCheckoutError(errMsg);
      if (isInstitute && (errMsg.toLowerCase().includes('domain') || errMsg.toLowerCase().includes('email') || errMsg.toLowerCase().includes('college'))) {
        setInstituteError(`⚠️ ${errMsg}`);
        setShowInstituteModal(true);
      } else {
        alert(`⚠️ Booking Error: ${errMsg}`);
      }
    } finally {
      setCheckoutLoading(false);
    }

  }, [selectedSeat, seatLockToken, activeShift, library, id, navigate, govtForm, instituteForm, timeMode, instituteTimeMode, customStartTime, customDurationMinutes, flexibleDurationMinutes, shifts, computeBookingWindow]);


  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans pb-24">
      {activeDetailTab !== ('seat_map' as any) ? (
        <LibraryDetailInfo 
          library={library} 
          shifts={shifts}
          activeShift={activeShift}
          shiftFreeSeats={shiftFreeSeats}
          onBack={() => navigate(-1)} 
          onBookSeat={() => setActiveDetailTab('seat_map' as any)} 
        />
      ) : (
        <div className={`w-full min-h-screen font-sans pb-36 transition-colors duration-200 ${
          isDark ? 'bg-[#0a0d14] text-slate-100' : 'bg-[#f8fafc] text-slate-900'
        }`}>
          {/* TOP NAV BAR - THEME ADAPTIVE */}
          <div className={`backdrop-blur-md sticky top-0 z-30 shadow-md transition-colors duration-200 ${
            isDark ? 'bg-[#0c1120]/95 border-b border-amber-500/20' : 'bg-white/95 border-b border-slate-200'
          }`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
              <button 
                onClick={() => setActiveDetailTab('overview')} 
                className={`flex items-center gap-2 text-sm font-bold transition-colors p-2 -ml-2 rounded-xl ${
                  isDark 
                    ? 'text-amber-200/90 hover:text-amber-400 hover:bg-white/5' 
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
                </svg>
                <span className="hidden sm:inline">Back to Overview</span>
              </button>

              <div className="flex items-center gap-3">
                <span className={`text-lg sm:text-xl font-black tracking-tight ${
                  isDark ? 'text-amber-50' : 'text-slate-900'
                }`}>
                  Choose a Seat
                </span>
                <span className={`px-3 py-0.5 rounded-full text-xs font-extrabold border ${
                  isDark 
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' 
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}>
                  {library?.name || 'Central Library - IIT Bhilai'}
                </span>
              </div>

              {/* DYNAMIC TIME COUNTER & THEME TOGGLE */}
              <div className="flex items-center gap-2">
                <span className={`text-xs sm:text-sm border rounded-xl px-3 py-1.5 font-mono font-bold flex items-center gap-2 shadow-sm ${
                  secondsLeft !== null && secondsLeft < 60
                    ? 'border-rose-400 bg-rose-500/10 text-rose-500 animate-pulse'
                    : isDark
                    ? 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}>
                  <span className="text-base text-amber-500">⏱</span>
                  <span>
                    {(() => {
                      const total = secondsLeft !== null ? secondsLeft : countdownSeconds;
                      const m = Math.floor(total / 60);
                      const s = total % 60;
                      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
                    })()}
                  </span>
                  <span className={`text-[10px] uppercase font-bold hidden sm:inline ${
                    isDark ? 'text-amber-400/70' : 'text-amber-800'
                  }`}>Hold Window</span>
                </span>

                <button
                  onClick={() => setTheme(isDark ? 'light' : 'dark')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                    isDark 
                      ? 'bg-[#161f33] hover:bg-[#1f2b46] border-amber-500/40 text-amber-300' 
                      : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                  }`}
                  title="Toggle Light / Dark Theme"
                >
                  <span>{isDark ? '☀️ Light' : '🌙 Dark'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {/* STEP FLOW INDICATOR */}
            <div className="flex items-center gap-6 text-xs sm:text-sm font-bold text-slate-500 mb-6 border-b border-slate-800/80 pb-3">
              <span className="text-amber-400 font-extrabold border-b-2 border-amber-400 pb-3 -mb-3 flex items-center gap-1.5">
                <span>1.</span> Layout & Seat Map ↗
              </span>
              <span className="hover:text-slate-300 cursor-pointer flex items-center gap-1.5">
                <span>2.</span> Identity Verification ↗
              </span>
              <span className="hover:text-slate-300 cursor-pointer flex items-center gap-1.5">
                <span>3.</span> Live Pass Issuance
              </span>
            </div>

            {/* DYNAMIC POLICY & OPERATING HOURS SUMMARY CARD */}
            <div className={`rounded-3xl border p-5 sm:p-6 shadow-xl mb-6 relative overflow-hidden transition-colors duration-200 ${
              isDark ? 'bg-[#111726] border-slate-800' : 'bg-white border-slate-200 shadow-md'
            }`}>
              <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/5 rounded-full blur-3xl pointer-events-none"></div>

              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-2xl">🏛️</span>
                    <h3 className={`text-base sm:text-lg font-black ${isDark ? 'text-amber-50' : 'text-slate-900'}`}>
                      {isInstitute 
                        ? 'Institutional Academic Seat Allocation Policy' 
                        : isGovernment 
                        ? 'Civic Open Learning Access Policy' 
                        : 'Standard Library Membership Policy'}
                    </h3>
                    <span className="px-3 py-0.5 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      {isInstitute || isGovernment || library?.isFree ? '100% Free Campus Pass' : 'Subsidized'}
                    </span>
                  </div>

                  {(() => {
                    const slotInfo = getSelectedSlotInfo();
                    const totalSeatsCount = seats.length || library?.total_seats || 70;
                    const occupiedCount = seats.filter((s) => s.status !== 'AVAILABLE').length;
                    return (
                      <>
                        <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <strong>{slotInfo.slotName}</strong> ({slotInfo.timing}) • Scheduled for{' '}
                          <strong className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                            {bookingDates[bookingDateOffset]?.day}, {bookingDates[bookingDateOffset]?.formatted}
                          </strong>
                        </p>
                        <div className={`text-xs flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          <span>🏢 Domain: <strong className={isDark ? 'text-amber-300' : 'text-amber-700'}>@{library?.allowed_email_domain || 'iitbhilai.ac.in'}</strong></span>
                          <span>⚡ Power Sockets: <strong className={isDark ? 'text-amber-300' : 'text-amber-700'}>All Desks & Sofas</strong></span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            🟢 {totalSeatsCount - occupiedCount} Free • 🔴 {occupiedCount} / {totalSeatsCount} Occupied in Selected Slot
                          </span>
                        </div>
                      </>
                    );
                  })()}

                  {/* MODE SWITCHER: PRESET SHIFTS VS CUSTOM TIME SLOT */}
                  <div className="pt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInstituteTimeMode('SHIFT');
                        setTimeMode('SHIFT');
                        setSelectedSeat(null);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                        (isInstitute ? instituteTimeMode !== 'CUSTOM' : timeMode !== 'CUSTOM')
                          ? 'bg-[#ffdb4d] text-slate-950 border-amber-400 shadow-sm'
                          : isDark
                          ? 'bg-[#161f33] text-slate-300 border-slate-700 hover:border-amber-400/50'
                          : 'bg-slate-100 text-slate-700 border-slate-300 hover:border-amber-400'
                      }`}
                    >
                      📅 Preset Academic Shifts
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInstituteTimeMode('CUSTOM');
                        setTimeMode('CUSTOM');
                        setSelectedSeat(null);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                        (isInstitute ? instituteTimeMode === 'CUSTOM' : timeMode === 'CUSTOM')
                          ? 'bg-[#ffdb4d] text-slate-950 border-amber-400 shadow-sm'
                          : isDark
                          ? 'bg-[#161f33] text-slate-300 border-slate-700 hover:border-amber-400/50'
                          : 'bg-slate-100 text-slate-700 border-slate-300 hover:border-amber-400'
                      }`}
                    >
                      ⏱️ Custom Time Slot
                    </button>
                  </div>
                </div>

                {/* DYNAMIC SHIFT OR CUSTOM TIME SLOT PICKER */}
                {(isInstitute ? instituteTimeMode === 'CUSTOM' : timeMode === 'CUSTOM') ? (
                  <div className={`p-4 rounded-2xl border space-y-3 lg:min-w-[360px] ${
                    isDark ? 'bg-[#161f33] border-amber-500/30' : 'bg-amber-50/60 border-amber-300'
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-black uppercase tracking-wider ${isDark ? 'text-amber-300' : 'text-amber-900'}`}>
                        Flexible Date &amp; Time (Min +2m from watch, Max 6h)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const twoMins = new Date(Date.now() + 2 * 60000);
                          const hhmm = `${String(twoMins.getHours()).padStart(2, '0')}:${String(twoMins.getMinutes()).padStart(2, '0')}`;
                          setBookingDateOffset(0);
                          setCustomStartTime(hhmm);
                          setSelectedSeat(null);
                          setSeatConflictSuggestion(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#ffdb4d] text-slate-950 text-[10px] font-black uppercase hover:bg-amber-400 transition cursor-pointer"
                      >
                        ⚡ Now (+2m)
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className={`text-xs font-black uppercase tracking-wider ${isDark ? 'text-amber-300' : 'text-amber-900'}`}>
                        Arrival Start Time:
                      </label>
                      <input
                        type="time"
                        value={customStartTime || (() => {
                          const d = new Date(Date.now() + 2 * 60000);
                          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                        })()}
                        onChange={(e) => {
                          setCustomStartTime(e.target.value);
                          setSelectedSeat(null);
                          setSeatConflictSuggestion(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold outline-none ${
                          isDark ? 'bg-[#0c1120] border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      />
                    </div>
                    <div>
                      <span className={`block text-[11px] font-bold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        Study Duration (Max 6h/day):
                      </span>
                      <div className="grid grid-cols-6 gap-1.5">
                        {[60, 120, 180, 240, 300, 360].map((mins) => {
                          const currentDur = isInstitute ? flexibleDurationMinutes : customDurationMinutes;
                          const active = currentDur === mins;
                          return (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                if (isInstitute) setFlexibleDurationMinutes(mins);
                                else setCustomDurationMinutes(mins);
                                setSelectedSeat(null);
                              }}
                              className={`py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                                active
                                  ? 'bg-[#ffdb4d] text-slate-950 border-amber-400 shadow-sm'
                                  : isDark
                                  ? 'bg-[#0c1120] text-slate-300 border-slate-700 hover:border-amber-400/50'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400'
                              }`}
                            >
                              {mins / 60}h
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {(() => {
                      const w = computeBookingWindow();
                      if (w.isPastEnd || w.isPastStart) {
                        return (
                          <div className="text-[11px] font-bold text-rose-500">
                            ⚠️ Start time must be at least 2 minutes from current watch time. Click &ldquo;Now (+2m)&rdquo; or choose Tomorrow.
                          </div>
                        );
                      }
                      return (
                        <div className="text-[11px] font-mono text-emerald-500 font-bold">
                          ✓ Window: {getSelectedSlotInfo().timingShort} ({bookingDates[bookingDateOffset]?.day})
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="shrink-0 flex flex-wrap gap-2 pt-2 lg:pt-0 lg:max-w-[560px]">
                    {shifts.map((shift) => {
                      const isSelected = activeShift?.id === shift.id;
                      const freeCount = shiftFreeSeats[shift.id] ?? seats.filter(s => s.status === 'AVAILABLE').length;
                      const shiftWin = computeBookingWindow(bookingDateOffset, shift, 'SHIFT');
                      const isEndedToday = bookingDateOffset === 0 && shiftWin.isPastEnd;
                      return (
                        <button
                          key={shift.id}
                          disabled={isEndedToday}
                          onClick={() => {
                            setInstituteTimeMode('SHIFT');
                            setTimeMode('SHIFT');
                            setActiveShift(shift);
                            setSelectedSeat(null);
                          }}
                          className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold transition-all flex flex-col items-start gap-0.5 border ${
                            isEndedToday
                              ? 'bg-slate-800/40 text-slate-500 border-slate-800 cursor-not-allowed opacity-50'
                              : isSelected
                              ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20 ring-2 ring-amber-400/40 cursor-pointer'
                              : isDark
                              ? 'bg-[#161f33] hover:bg-[#1d2944] text-slate-200 border-slate-700/80 hover:border-amber-400/40 cursor-pointer'
                              : 'bg-slate-50 hover:bg-amber-50 text-slate-800 border-slate-300 hover:border-amber-400 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{shift.shift_name}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              isEndedToday
                                ? 'bg-slate-900 text-slate-500'
                                : isSelected
                                ? 'bg-slate-950 text-amber-300'
                                : isDark
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-amber-100 text-amber-900'
                            }`}>
                              {isEndedToday ? 'Ended' : `${freeCount} free`}
                            </span>
                          </div>
                          <span className={`text-[11px] font-normal font-mono ${isSelected ? 'text-slate-900 font-semibold' : isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

                            {/* BOOKMYSHOW 3-DAY ADVANCE DATE PICKER */}
              <div className="mt-5 pt-4 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-base">📅</span>
                    <span className="text-xs font-black uppercase tracking-wider text-amber-500 dark:text-amber-400">
                      Select Booking Date (3-Day Prior Horizon):
                    </span>
                    <span className="text-xs font-bold text-slate-300">
                      • {bookingDates[bookingDateOffset]?.formatted}
                    </span>
                  </div>

                  <button
                    onClick={handleAutoSelectBestSeat}
                    className="px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md hover:scale-105 transition flex items-center gap-1.5 cursor-pointer ml-auto"
                    title="Automatically find and pick the best available seat"
                  >
                    <span>⚡</span> Auto Select Best Seat
                  </button>
                </div>

                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {bookingDates.map((bDate) => {
                    const isSelected = bookingDateOffset === bDate.offset;
                    return (
                      <button
                        key={bDate.offset}
                        onClick={() => {
                          setBookingDateOffset(bDate.offset);
                          setSelectedSeat(null);
                        }}
                        className={`px-4 py-2 rounded-2xl flex flex-col items-center justify-center min-w-[80px] transition-all border cursor-pointer ${
                          isSelected
                            ? 'bg-[#ffdb4d] text-slate-950 border-amber-500 shadow-md font-black scale-105'
                            : 'bg-[#161f33] text-slate-300 border-slate-700/80 hover:border-amber-400/50 font-bold'
                        }`}
                      >
                        <span className="text-[10px] uppercase font-bold tracking-wider">{bDate.day}</span>
                        <span className="text-base font-black leading-tight">{bDate.date}</span>
                        <span className="text-[9px] font-semibold">{bDate.month}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* DYNAMIC ZONE FILTER TABS */}
              <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-amber-400/80 uppercase tracking-widest mr-1">Zone Filter:</span>
                  <button
                    onClick={() => setSeatZoneFilter('ALL')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all ${
                      seatZoneFilter === 'ALL'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md'
                        : 'bg-[#161f33] text-slate-300 hover:bg-[#1d2944] border border-slate-700/60'
                    }`}
                  >
                    All Seats ({displayedSeats.length})
                  </button>
                  <button
                    onClick={() => setSeatZoneFilter('SOFA')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      seatZoneFilter === 'SOFA'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md'
                        : 'bg-[#161f33] text-slate-300 hover:bg-[#1d2944] border border-slate-700/60'
                    }`}
                  >
                    <span>🛋️</span> Luxury Sofas ({displayedSeats.filter(s => s.is_sofa || s.seatCode.startsWith('S')).length})
                  </button>
                  <button
                    onClick={() => setSeatZoneFilter('TABLE')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      seatZoneFilter === 'TABLE'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md'
                        : 'bg-[#161f33] text-slate-300 hover:bg-[#1d2944] border border-slate-700/60'
                    }`}
                  >
                    <span>🪑</span> Collaborative Tables ({displayedSeats.filter(s => !s.is_sofa && (s.seat_type === 'TABLE' || s.seatCode.startsWith('T'))).length})
                  </button>
                  <button
                    onClick={() => setSeatZoneFilter('DESK')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      seatZoneFilter === 'DESK'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md'
                        : 'bg-[#161f33] text-slate-300 hover:bg-[#1d2944] border border-slate-700/60'
                    }`}
                  >
                    <span>💻</span> Focus Desks ({displayedSeats.filter(s => !s.is_sofa && s.seat_type !== 'TABLE' && !s.seatCode.startsWith('S') && !s.seatCode.startsWith('T')).length})
                  </button>
                  <button
                    onClick={() => setSeatZoneFilter('SOCKET')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                      seatZoneFilter === 'SOCKET'
                        ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-md'
                        : 'bg-[#161f33] text-slate-300 hover:bg-[#1d2944] border border-slate-700/60'
                    }`}
                  >
                    <span>⚡</span> With Socket ({displayedSeats.filter(s => s.has_power_socket).length})
                  </button>
                </div>

                <button
                  onClick={() => {
                    const available = displayedSeats.filter(s => s.status === 'AVAILABLE');
                    if (available.length > 0) {
                      const preferred = available.find(s => s.has_power_socket && (s.is_sofa || s.seatCode.startsWith('S')))
                        || available.find(s => s.has_power_socket)
                        || available[0];
                      handleSeatSelect(preferred);
                    }
                  }}
                  className="px-4 py-2 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-400/20 flex items-center gap-1.5 transition-all hover:scale-105"
                >
                  <span>✨</span> Auto-Pick Best Available Seat
                </button>
              </div>
            </div>

            {/* VIEW MODE TOGGLE: SVG ROUND HALL BLUEPRINT vs CATEGORIZED ZONES */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('SVG_BLUEPRINT')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    viewMode === 'SVG_BLUEPRINT'
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 ring-2 ring-amber-400/50'
                      : isDark
                      ? 'bg-[#161f33] text-slate-300 hover:bg-[#1f2b46] border border-slate-700/80'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  <span>🏛️</span> Round Hall Blueprint (SVG)
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('ZONE_GRID')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    viewMode === 'ZONE_GRID'
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 ring-2 ring-amber-400/50'
                      : isDark
                      ? 'bg-[#161f33] text-slate-300 hover:bg-[#1f2b46] border border-slate-700/80'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  <span>📋</span> Categorized Zones (Grid)
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-amber-500">
                <span>⚡ Coordinate &amp; Polar Numbered Layout (68 Spots)</span>
              </div>
            </div>

            {viewMode === 'SVG_BLUEPRINT' ? (
              <div className="mb-8">
                <SvgCurvedSeatMap
                  seats={seats}
                  layoutObjects={layoutObjects}
                  selectedSeat={selectedSeat}
                  onSelectSeat={handleSeatSelect}
                  isDark={isDark}
                />
              </div>
            ) : (
            /* SEAT MAP LAYOUT - THEME ADAPTIVE CONTAINER */
            <div className={`rounded-3xl border p-6 sm:p-8 shadow-xl mb-8 transition-colors duration-200 ${
              isDark ? 'bg-[#111726] border-slate-800' : 'bg-white border-slate-200 shadow-md'
            }`}>
              <div className="text-center mb-8">
                <div className={`inline-block px-8 py-2.5 rounded-2xl border font-extrabold text-xs uppercase tracking-[0.25em] shadow-md ${
                  isDark ? 'bg-[#161f33] border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}>
                  🚪 Main Entrance • Central Library Hall (IIT Bhilai)
                </div>
              </div>

              {/* SEAT ZONES RENDERING */}
              <div className="space-y-8">
                {/* ZONE 1: LUXURY SOFAS */}
                {(seatZoneFilter === 'ALL' || seatZoneFilter === 'SOFA' || seatZoneFilter === 'SOCKET') && (
                  <div className={`p-5 rounded-3xl border ${
                    isDark ? 'bg-gradient-to-b from-amber-950/20 to-transparent border-amber-500/30' : 'bg-amber-50/50 border-amber-200'
                  }`}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🛋️</span>
                        <h4 className={`text-sm font-black uppercase tracking-wide ${isDark ? 'text-amber-300' : 'text-amber-900'}`}>
                          Zone A: Luxury Sofa Lounge (S01 – S10)
                        </h4>
                        <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                          isDark ? 'text-amber-200 bg-amber-500/20 border-amber-500/30' : 'text-amber-950 bg-amber-200 border-amber-300'
                        }`}>
                          Ergonomic Foam • Dual Sockets
                        </span>
                      </div>
                      <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>10 Luxury Desks</span>
                    </div>

                    <div className="grid grid-cols-5 sm:grid-cols-5 md:grid-cols-10 gap-3">
                      {displayedSeats.filter(s => s.is_sofa || s.seatCode.startsWith('S')).map((seat) => {
                        const isSelected = selectedSeat?.id === seat.id;
                        const isBooked = seat.status === 'BOOKED' || seat.status === 'LOCKED' || seat.status === 'IN_USE';
                        return (
                          <button
                            key={seat.id}
                            disabled={isBooked}
                            onClick={() => !isBooked && handleSeatSelect(seat)}
                            className={`relative h-14 rounded-2xl border font-black text-sm transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 ring-4 ring-amber-400/40 shadow-xl shadow-amber-400/30 scale-105 z-10'
                                  : 'bg-[#ffdb4d] text-slate-950 ring-4 ring-amber-400/50 border-amber-400 shadow-xl scale-105 z-10'
                                : isBooked
                                ? isDark
                                  ? 'bg-[#0e1320] border-slate-800/80 text-slate-500 cursor-not-allowed opacity-60'
                                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                : isDark
                                ? 'bg-[#161f33] hover:bg-[#1f2b46] border-slate-700/80 text-amber-50 hover:border-amber-400 hover:scale-105 shadow-sm'
                                : 'bg-white hover:bg-amber-50 border-slate-300 text-slate-900 hover:border-amber-400 hover:scale-105 shadow-xs'
                            }`}
                          >
                            <span className="text-xs">{seat.seatCode}</span>
                            <span className={`text-[10px] flex items-center gap-0.5 ${isSelected ? 'text-slate-900 font-bold' : isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {isBooked ? '🔒 Taken' : '⚡ Sofa'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ZONE 2: COLLABORATIVE STUDY TABLES */}
                {(seatZoneFilter === 'ALL' || seatZoneFilter === 'TABLE' || seatZoneFilter === 'SOCKET') && (
                  <div className={`p-5 rounded-3xl border ${
                    isDark ? 'bg-gradient-to-b from-blue-950/20 to-transparent border-blue-500/30' : 'bg-blue-50/40 border-blue-200'
                  }`}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🪑</span>
                        <h4 className={`text-sm font-black uppercase tracking-wide ${isDark ? 'text-blue-300' : 'text-blue-900'}`}>
                          Zone B: Collaborative Study Tables (T01 – T20)
                        </h4>
                        <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                          isDark ? 'text-blue-200 bg-blue-500/20 border-blue-500/30' : 'text-blue-950 bg-blue-200 border-blue-300'
                        }`}>
                          Group Discussion Hubs
                        </span>
                      </div>
                      <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>20 Desks</span>
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-10 gap-3">
                      {displayedSeats.filter(s => !s.is_sofa && (s.seat_type === 'TABLE' || s.seatCode.startsWith('T'))).map((seat) => {
                        const isSelected = selectedSeat?.id === seat.id;
                        const isBooked = seat.status === 'BOOKED' || seat.status === 'LOCKED' || seat.status === 'IN_USE';
                        return (
                          <button
                            key={seat.id}
                            disabled={isBooked}
                            onClick={() => !isBooked && handleSeatSelect(seat)}
                            className={`relative h-14 rounded-2xl border font-black text-sm transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 ring-4 ring-amber-400/40 shadow-xl shadow-amber-400/30 scale-105 z-10'
                                  : 'bg-[#ffdb4d] text-slate-950 ring-4 ring-amber-400/50 border-amber-400 shadow-xl scale-105 z-10'
                                : isBooked
                                ? isDark
                                  ? 'bg-[#0e1320] border-slate-800/80 text-slate-500 cursor-not-allowed opacity-60'
                                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                : isDark
                                ? 'bg-[#161f33] hover:bg-[#1f2b46] border-slate-700/80 text-amber-50 hover:border-blue-400 hover:scale-105 shadow-sm'
                                : 'bg-white hover:bg-blue-50 border-slate-300 text-slate-900 hover:border-blue-400 hover:scale-105 shadow-xs'
                            }`}
                          >
                            <span className="text-xs">{seat.seatCode}</span>
                            <span className={`text-[10px] flex items-center gap-0.5 ${isSelected ? 'text-slate-900 font-bold' : isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {isBooked ? '🔒 Taken' : '⚡ Table'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ZONE 3: FOCUS STUDY DESKS */}
                {(seatZoneFilter === 'ALL' || seatZoneFilter === 'DESK' || seatZoneFilter === 'SOCKET') && (
                  <div className={`p-5 rounded-3xl border ${
                    isDark ? 'bg-gradient-to-b from-slate-900/60 to-transparent border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">💻</span>
                        <h4 className={`text-sm font-black uppercase tracking-wide ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          Zone C: Individual Silent Focus Desks (D01 – D40)
                        </h4>
                        <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                          isDark ? 'text-slate-300 bg-slate-800 border-slate-700' : 'text-slate-700 bg-slate-200 border-slate-300'
                        }`}>
                          Quiet Research Zone
                        </span>
                      </div>
                      <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>40 Desks</span>
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3">
                      {displayedSeats.filter(s => !s.is_sofa && s.seat_type !== 'TABLE' && !s.seatCode.startsWith('S') && !s.seatCode.startsWith('T')).map((seat) => {
                        const isSelected = selectedSeat?.id === seat.id;
                        const isBooked = seat.status === 'BOOKED' || seat.status === 'LOCKED' || seat.status === 'IN_USE';
                        return (
                          <button
                            key={seat.id}
                            disabled={isBooked}
                            onClick={() => !isBooked && handleSeatSelect(seat)}
                            className={`relative h-14 rounded-2xl border font-black text-sm transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                              isSelected
                                ? isDark
                                  ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-slate-950 ring-4 ring-amber-400/40 shadow-xl shadow-amber-400/30 scale-105 z-10'
                                  : 'bg-[#ffdb4d] text-slate-950 ring-4 ring-amber-400/50 border-amber-400 shadow-xl scale-105 z-10'
                                : isBooked
                                ? isDark
                                  ? 'bg-[#0e1320] border-slate-800/80 text-slate-500 cursor-not-allowed opacity-60'
                                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                : isDark
                                ? 'bg-[#161f33] hover:bg-[#1f2b46] border-slate-700/80 text-amber-50 hover:border-amber-400/60 hover:scale-105 shadow-sm'
                                : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900 hover:border-amber-400 hover:scale-105 shadow-xs'
                            }`}
                          >
                            <span className="text-xs">{seat.seatCode}</span>
                            <span className={`text-[10px] flex items-center gap-0.5 ${isSelected ? 'text-slate-900 font-bold' : isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {isBooked ? '🔒 Taken' : (seat.has_power_socket ? '⚡ Desk' : '💻 Desk')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* LIVE LEGEND */}
              <div className={`mt-8 pt-6 border-t flex flex-wrap items-center justify-center gap-6 text-xs font-bold ${
                isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-600'
              }`}>
                <span className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-md border inline-block ${isDark ? 'border-slate-700 bg-[#161f33]' : 'border-slate-300 bg-white'}`}></span>
                  <span>Available ({seats.filter(s => s.status === 'AVAILABLE').length})</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-md border inline-block text-[10px] flex items-center justify-center ${isDark ? 'border-slate-800 bg-[#0e1320] text-slate-500' : 'border-slate-200 bg-slate-100 text-slate-400'}`}>🔒</span>
                  <span>Taken / Occupied ({seats.filter(s => s.status !== 'AVAILABLE').length})</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 rounded-md bg-[#ffdb4d] border border-amber-400 inline-block shadow-sm"></span>
                  <span className={isDark ? 'text-amber-300' : 'text-amber-900'}>Your Selection</span>
                </span>
                <span className="flex items-center gap-1.5 text-amber-500 font-bold">
                  <span>⚡</span>
                  <span>Power Socket Ready</span>
                </span>
              </div>
            </div>
            )}

            {/* SMART SEAT CONFLICT & ALTERNATIVE SUGGESTION BANNER */}
            {seatConflictSuggestion && (
              <div className={`rounded-3xl border p-5 mb-6 space-y-3 ${
                isDark ? 'bg-amber-950/25 border-amber-500/40 text-amber-100' : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-black flex items-center gap-2">
                      <span>⚠️</span> Seat {seatConflictSuggestion.seatCode} Has a Booking Conflict
                    </h4>
                    <p className={`text-xs mt-1 ${isDark ? 'text-amber-200/85' : 'text-amber-900/85'}`}>
                      {seatConflictSuggestion.conflictStart && seatConflictSuggestion.conflictEnd ? (
                        <>
                          Already booked from{' '}
                          <strong>{new Date(seatConflictSuggestion.conflictStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong> to{' '}
                          <strong>{new Date(seatConflictSuggestion.conflictEnd).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>.
                          {seatConflictSuggestion.freeMinutesBeforeConflict > 0 && (
                            <> Free only for <strong>{Math.floor(seatConflictSuggestion.freeMinutesBeforeConflict / 60)}h {seatConflictSuggestion.freeMinutesBeforeConflict % 60}m</strong> before conflict.</>
                          )}
                          {seatConflictSuggestion.freeAfterTime && (
                            <> Becomes empty after <strong>{new Date(seatConflictSuggestion.freeAfterTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>.</>
                          )}
                        </>
                      ) : (
                        'This seat is currently occupied or reserved for part of your selected window.'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSeatConflictSuggestion(null)}
                    className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {(seatConflictSuggestion.alternativeSeatsForFullWindow || []).length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      ✅ Alternative seats free for your full {Math.round((seatConflictSuggestion.requestedMinutes || 60) / 60 * 10) / 10}h window:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {seatConflictSuggestion.alternativeSeatsForFullWindow.map((alt: any) => {
                        const matched = seats.find(s => s.id === alt.id || s.seatCode === alt.seat_code);
                        return (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => {
                              setSeatConflictSuggestion(null);
                              if (matched) handleSeatSelect(matched);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer shadow-sm"
                          >
                            Switch to {alt.seat_code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(seatConflictSuggestion.partialSeatsNow || []).length > 0 && (
                      <p className="text-xs font-semibold">
                        💡 No single seat is free for the full duration. You can book{' '}
                        <strong>{seatConflictSuggestion.partialSeatsNow.map((p: any) => p.seat_code).join(', ')}</strong> now and switch to{' '}
                        <strong>{seatConflictSuggestion.seatCode}</strong> once it vacates, or join the waiting queue:
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={queueJoining}
                      onClick={handleJoinSeatQueue}
                      className="px-4 py-2 rounded-xl bg-[#ffdb4d] hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer"
                    >
                      {queueJoining ? 'Joining Queue...' : '⏳ Join Waiting Queue'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* WAITING QUEUE BANNER WHEN SELECTED SLOT HAS ZERO FREE SEATS */}
            {seats.length > 0 && seats.filter(s => s.status === 'AVAILABLE').length === 0 && (
              <div className={`rounded-3xl border p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDark ? 'bg-amber-950/20 border-amber-500/40 text-amber-100' : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}>
                <div>
                  <h4 className="text-base font-black flex items-center gap-2">
                    <span>⏳</span> All {seats.length} Seats Reserved for This Slot
                  </h4>
                  <p className={`text-xs mt-1 ${isDark ? 'text-amber-200/80' : 'text-amber-900/80'}`}>
                    Join the FIFO waiting queue and you will be offered the next seat automatically when a student vacates or reduces time.
                  </p>
                  {queueStatusMsg && (
                    <p className="text-xs font-bold text-emerald-500 mt-2">{queueStatusMsg}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={queueJoining}
                  onClick={handleJoinSeatQueue}
                  className="px-6 py-3 rounded-2xl bg-[#ffdb4d] hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {queueJoining ? 'Joining Queue...' : '⏳ Join Waiting Queue'}
                </button>
              </div>
            )}
          </div>

          {/* FULL WIDTH STICKY ACTION BAR - THEME ADAPTIVE */}
          <div className={`fixed bottom-0 left-0 right-0 p-4 pb-safe z-30 shadow-2xl backdrop-blur-md transition-colors duration-200 ${
            isDark 
              ? 'bg-[#0c1120]/95 border-t border-amber-500/20 text-amber-50' 
              : 'bg-white/95 border-t border-slate-200 text-slate-900'
          }`}>
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`font-black text-lg sm:text-xl ${isDark ? 'text-amber-50' : 'text-slate-900'}`}>
                    {selectedSeat ? (
                      <>
                        Seat {selectedSeat.seatCode}
                        <span className={`text-xs font-normal ml-2 ${isDark ? 'text-amber-200/80' : 'text-slate-600'}`}>
                          ({selectedSeat.is_sofa ? '🛋️ Luxury Sofa' : (selectedSeat.seat_type === 'TABLE' || selectedSeat.seatCode.startsWith('T')) ? '🪑 Collaborative Table' : '💻 Focus Desk'}
                          {selectedSeat.has_power_socket ? ' • ⚡ Socket' : ''})
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400 font-medium text-base">Select an available desk from the map above</span>
                    )}
                  </span>
                </div>
                
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span className="font-bold text-amber-500">
                    📅 {bookingDates[bookingDateOffset]?.day}, {bookingDates[bookingDateOffset]?.formatted} • {getSelectedSlotInfo().timing}
                  </span>
                  <span>•</span>
                  {isInstitute ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      FREE Academic Study Access (@{library?.allowed_email_domain || 'iitbhilai.ac.in'})
                    </span>
                  ) : (
                    <span>₹{activeShift?.monthly_price || 800} / month • {getSelectedSlotInfo().slotName}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  disabled={!selectedSeat || checkoutLoading}
                  onClick={handleCheckout}
                  className={`px-8 py-3.5 rounded-2xl font-black text-sm sm:text-base transition-all shadow-xl flex items-center justify-center gap-2 ${
                    !selectedSeat
                      ? isDark
                        ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                        : 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                      : isDark
                      ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 hover:scale-105 shadow-amber-400/20 cursor-pointer'
                      : 'bg-[#ffdb4d] hover:bg-[#f59e0b] text-slate-950 hover:scale-105 shadow-amber-500/30 cursor-pointer'
                  }`}
                >
                  {checkoutLoading ? (
                    <>
                      <span className="animate-spin text-base">⏳</span>
                      <span>Reserving Seat Live...</span>
                    </>
                  ) : isInstitute ? (
                    <>
                      <span>Reserve Free Institute Seat</span>
                      <span>→</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Confirmation</span>
                      <span>→</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── IN-MODAL GUEST HANDSHAKE AUTHENTICATION MODAL ── */}
      {showGuestModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c1120] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => {
                setShowGuestModal(false);
                setGuestStep('EMAIL');
                setGuestError(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white text-lg font-bold"
            >
              ✕
            </button>

            {guestStep === 'EMAIL' && (
              <>
                <div className="text-center mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3 text-xl font-bold">
                    ✉️
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Enter Your Email to Continue
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    We'll check if you have an account or guide you through quick instant booking setup.
                  </p>
                </div>

                <form onSubmit={handleGuestEmailCheck} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={guestEmail}
                      onChange={e => setGuestEmail(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      placeholder="student@example.com"
                    />
                  </div>

                  {guestError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                      {guestError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={guestChecking}
                    className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/25 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {guestChecking ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Checking Email...
                      </>
                    ) : (
                      'Continue to Booking →'
                    )}
                  </button>
                </form>
              </>
            )}

            {guestStep === 'LOGIN' && (
              <>
                <div className="text-center mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3 text-xl font-bold">
                    🔑
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Welcome Back!
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    An account exists for <span className="font-bold text-indigo-500 font-mono">{guestEmail}</span>. Enter your password to sign in &amp; complete your seat booking.
                  </p>
                </div>

                <form onSubmit={handleGuestLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={guestPassword}
                      onChange={e => setGuestPassword(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="••••••••"
                    />
                  </div>

                  {guestError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                      {guestError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={guestChecking}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {guestChecking ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Signing In...
                      </>
                    ) : (
                      'Sign In & Confirm Seat Booking →'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setGuestStep('EMAIL')}
                    className="w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold"
                  >
                    ← Change Email Address
                  </button>
                </form>
              </>
            )}

            {guestStep === 'SIGNUP' && (
              <>
                <div className="text-center mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-2 text-xl font-bold">
                    🎓
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Quick Account Setup
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Create a password to set up your student account for <span className="font-bold text-indigo-500 font-mono">{guestEmail}</span>.
                  </p>
                </div>

                <form onSubmit={handleGuestSignupSubmit} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={guestFullName}
                      onChange={e => setGuestFullName(e.target.value)}
                      placeholder="e.g. Aaditya Jha"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-sm font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Gender *
                      </label>
                      <select
                        value={guestGender}
                        onChange={e => setGuestGender(e.target.value as any)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold"
                      >
                        <option value="FEMALE">Female ♀</option>
                        <option value="MALE">Male ♂</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={e => setGuestPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Create Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={guestPassword}
                      onChange={e => setGuestPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-sm"
                    />
                  </div>

                  {guestError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                      {guestError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={guestChecking}
                    className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/25 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {guestChecking ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Creating Account...
                      </>
                    ) : (
                      'Create Account & Confirm Booking →'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setGuestStep('EMAIL')}
                    className="w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold"
                  >
                    ← Change Email Address
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── INSTITUTE COLLEGE STUDENT VERIFICATION MODAL ── */}
      {showInstituteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c1120] border border-emerald-500/30 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative">
            <button
              onClick={() => setShowInstituteModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white text-lg font-bold"
            >
              ✕
            </button>

            {/* ── STEP 0: RETURNING VERIFIED STUDENT 1-CLICK POPUP CONFIRMATION ── */}
            {instituteModalStep === 'CONFIRM_RETURNING' && (
              <div className="space-y-5">
                <div className="text-center">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3 text-xl font-bold">
                    ✓
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 uppercase tracking-widest">
                    ✓ Verified Returning Student Profile
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-2">
                    Confirm Seat Reservation
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Your college identity is already verified for <strong className="text-slate-800 dark:text-slate-200">{library?.name || 'this library'}</strong>.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-800">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Institute Email</span>
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{instituteForm.collegeEmail || savedProfile?.institute_email || '—'}</strong>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Institute ID Number *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 12340090"
                      value={instituteForm.collegeIdNumber}
                      onChange={e => { setInstituteError(null); setInstituteForm({ ...instituteForm, collegeIdNumber: e.target.value }); }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Branch *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. CSE / EE / ME"
                        value={instituteForm.branchDepartment}
                        onChange={e => { setInstituteError(null); setInstituteForm({ ...instituteForm, branchDepartment: e.target.value }); }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Batch *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 2024 / 2025"
                        value={instituteForm.degreeProgram}
                        onChange={e => { setInstituteError(null); setInstituteForm({ ...instituteForm, degreeProgram: e.target.value }); }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Gender</span>
                    <select
                      value={instituteForm.gender || 'FEMALE'}
                      onChange={e => setInstituteForm({ ...instituteForm, gender: e.target.value as any })}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      <option value="FEMALE">FEMALE</option>
                      <option value="MALE">MALE</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>
                </div>

                {instituteError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                    {instituteError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!instituteForm.collegeIdNumber.trim() || !instituteForm.branchDepartment.trim() || !instituteForm.degreeProgram.trim()) {
                      setInstituteError('Please enter your Institute ID, Branch, and Batch before confirming.');
                      return;
                    }
                    setShowInstituteModal(false);
                    handleCheckout(instituteForm);
                  }}
                  className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm shadow-xl shadow-emerald-600/25 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  ✓ Confirm &amp; Reserve Desk
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setInstituteModalStep('LOOKUP')}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold"
                  >
                    Change ID / Use a different College Identity →
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 1: INITIAL ID LOOKUP INPUT ── */}
            {instituteModalStep === 'LOOKUP' && (
              <div className="space-y-4">
                <div className="text-center mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3 text-xl font-bold">
                    🎓
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    College Student ID Lookup
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Enter your official college/institute student ID to check your roster status.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleIdLookup();
                  }}
                  className="space-y-4 text-xs"
                >
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      College Student ID Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={lookupIdInput}
                      onChange={e => setLookupIdInput(e.target.value)}
                      placeholder="e.g. 2024CS1049"
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-bold text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {instituteError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                      {instituteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={idLookupLoading}
                    className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm shadow-lg shadow-indigo-600/25 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {idLookupLoading ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Checking Roster...
                      </>
                    ) : (
                      'Lookup Student ID →'
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* ── STEP 2 CASE A: ID LISTED ON ROSTER ── */}
            {instituteModalStep === 'CASE_A' && (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-extrabold">
                    <span>✓</span>
                    <span>ID Found on Institute Roster!</span>
                  </div>
                  {rosterInfo?.studentName && (
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Roster Name: <strong>{rosterInfo.studentName}</strong> (ID: {instituteForm.collegeIdNumber})
                    </p>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setInstituteError(null);
                    const allowed = library?.allowedEmailDomain || library?.allowed_email_domain;
                    if (allowed) {
                      const cleanAllowed = allowed.replace('@', '').toLowerCase().trim();
                      const domain = instituteForm.collegeEmail.substring(instituteForm.collegeEmail.indexOf('@') + 1).toLowerCase().trim();
                      if (domain !== cleanAllowed && !domain.endsWith('.' + cleanAllowed)) {
                        setInstituteError(`⚠️ Email domain mismatch! This college library requires a valid @${cleanAllowed} email address.`);
                        return;
                      }
                    }
                    setShowInstituteModal(false);
                    handleCheckout(instituteForm);
                  }}
                  className="space-y-4 text-xs"
                >
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      College / Institute Email ID *
                    </label>
                    <input
                      type="email"
                      required
                      value={instituteForm.collegeEmail}
                      onChange={e => setInstituteForm({ ...instituteForm, collegeEmail: e.target.value })}
                      placeholder={library?.allowedEmailDomain ? `student@${library.allowedEmailDomain}` : 'student@college.ac.in'}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Gender * (Required for Girls Safety Reserved Desks)
                    </label>
                    <select
                      value={instituteForm.gender}
                      onChange={e => setInstituteForm({ ...instituteForm, gender: e.target.value as any })}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold text-sm"
                    >
                      <option value="FEMALE">Female (♀) - Eligible for Girls-Only Seats</option>
                      <option value="MALE">Male (♂)</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>

                  {instituteError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                      {instituteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                  >
                    Verify &amp; Confirm Desk →
                  </button>

                  <button
                    type="button"
                    onClick={() => setInstituteModalStep('LOOKUP')}
                    className="w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold"
                  >
                    ← Check Different ID Number
                  </button>
                </form>
              </div>
            )}

            {/* ── STEP 2 CASE B: ID NOT LISTED ON ROSTER ── */}
            {instituteModalStep === 'CASE_B' && (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-extrabold">
                    <span>⚠️</span>
                    <span>Notice: ID Not Pre-listed on Institute Roster</span>
                  </div>
                  <p className="text-[11px]">
                    ID <strong>{instituteForm.collegeIdNumber}</strong> is not listed yet. Please enter your complete student details below to create and link your profile.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setInstituteError(null);
                    const allowed = library?.allowedEmailDomain || library?.allowed_email_domain;
                    if (allowed) {
                      const cleanAllowed = allowed.replace('@', '').toLowerCase().trim();
                      const domain = instituteForm.collegeEmail.substring(instituteForm.collegeEmail.indexOf('@') + 1).toLowerCase().trim();
                      if (domain !== cleanAllowed && !domain.endsWith('.' + cleanAllowed)) {
                        setInstituteError(`⚠️ Email domain mismatch! This college library requires a valid @${cleanAllowed} email address.`);
                        return;
                      }
                    }
                    setShowInstituteModal(false);
                    handleCheckout(instituteForm);
                  }}
                  className="space-y-3.5 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={instituteForm.fullName}
                        onChange={e => setInstituteForm({ ...instituteForm, fullName: e.target.value })}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-sm font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Mobile Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={instituteForm.phone}
                        onChange={e => setInstituteForm({ ...instituteForm, phone: e.target.value })}
                        placeholder="9876543210"
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      College / Institute Email ID *
                    </label>
                    <input
                      type="email"
                      required
                      value={instituteForm.collegeEmail}
                      onChange={e => setInstituteForm({ ...instituteForm, collegeEmail: e.target.value })}
                      placeholder={library?.allowedEmailDomain ? `student@${library.allowedEmailDomain}` : 'student@college.ac.in'}
                      className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        College Student ID Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={instituteForm.collegeIdNumber}
                        onChange={e => setInstituteForm({ ...instituteForm, collegeIdNumber: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold text-sm"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Gender *
                      </label>
                      <select
                        value={instituteForm.gender}
                        onChange={e => setInstituteForm({ ...instituteForm, gender: e.target.value as any })}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold text-sm"
                      >
                        <option value="FEMALE">Female (♀)</option>
                        <option value="MALE">Male (♂)</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                  </div>

                  {instituteError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                      {instituteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow-lg shadow-indigo-600/25 transition cursor-pointer"
                  >
                    Register Identity &amp; Confirm Desk →
                  </button>

                  <button
                    type="button"
                    onClick={() => setInstituteModalStep('LOOKUP')}
                    className="w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold"
                  >
                    ← Check Different ID Number
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── DYNAMIC STUDENT IDENTITY & KYC REQUIREMENTS MODAL ── */}
      {(showDynamicKycModal || showGovtModal) && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c1120] border border-violet-500/30 dark:border-violet-500/20 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => {
                setShowDynamicKycModal(false);
                setShowGovtModal(false);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white text-lg font-bold"
            >
              ✕
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto mb-3 text-2xl">
                {isGovernment ? '🏛️' : '🪪'}
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isGovernment ? 'Government Library — Student Identity' : 'Student Verification & Identity'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {library?.name || 'This library'} requires basic verification before confirming your desk.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setDynamicKycError(null);
                const reqAadhaar = Boolean(identityRequirements?.requireAadhaarLast4 || (isGovernment && !identityRequirements));
                const reqPan = Boolean(identityRequirements?.requirePanMasked);
                const reqExam = Boolean(identityRequirements?.requireTargetExam || (isGovernment && !identityRequirements));
                const reqCollege = Boolean(identityRequirements?.requireCollegeName);
                const reqCustom = identityRequirements?.customFields || [];

                if (reqAadhaar) {
                  const a4 = dynamicKycForm.aadhaarLast4.trim();
                  if (!a4 || a4.length !== 4 || !/^\d{4}$/.test(a4)) {
                    setDynamicKycError('Please enter exactly the last 4 digits of your Aadhaar card.');
                    return;
                  }
                }
                if (reqPan && !dynamicKycForm.panMasked.trim()) {
                  setDynamicKycError('Please enter your PAN details.');
                  return;
                }
                if (reqExam && !dynamicKycForm.targetExam.trim()) {
                  setDynamicKycError('Please select or specify your target exam.');
                  return;
                }
                if (reqCollege && !dynamicKycForm.collegeName.trim()) {
                  setDynamicKycError('Please enter your College / University name.');
                  return;
                }
                for (const cf of reqCustom) {
                  if (cf.required && !dynamicKycForm.customFields[cf.name]?.trim()) {
                    setDynamicKycError(`Please provide ${cf.label}.`);
                    return;
                  }
                }

                setShowDynamicKycModal(false);
                setShowGovtModal(false);
                handleCheckout({
                  fullName: dynamicKycForm.fullName,
                  phoneNumber: dynamicKycForm.phoneNumber,
                  aadhaarLast4: dynamicKycForm.aadhaarLast4,
                  panMasked: dynamicKycForm.panMasked,
                  targetExam: dynamicKycForm.targetExam,
                  collegeName: dynamicKycForm.collegeName,
                  customFields: dynamicKycForm.customFields
                });
              }}
              className="space-y-4 text-xs max-h-[70vh] overflow-y-auto pr-1"
            >
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={dynamicKycForm.fullName}
                  onChange={e => setDynamicKycForm({ ...dynamicKycForm, fullName: e.target.value })}
                  placeholder="e.g. Ramesh Kumar Sharma"
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={dynamicKycForm.phoneNumber}
                  onChange={e => setDynamicKycForm({ ...dynamicKycForm, phoneNumber: e.target.value })}
                  placeholder="e.g. 9876543210"
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white font-mono text-sm"
                />
              </div>

              {(identityRequirements?.requireAadhaarLast4 || (isGovernment && !identityRequirements)) && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Aadhaar Last 4 Digits *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    value={dynamicKycForm.aadhaarLast4}
                    onChange={e => setDynamicKycForm({ ...dynamicKycForm, aadhaarLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    placeholder="XXXX"
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white font-mono text-base text-center tracking-widest"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Stored masked as XXXX-XXXX-1234 for privacy</span>
                </div>
              )}

              {identityRequirements?.requirePanMasked && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    PAN Card (Masked) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={dynamicKycForm.panMasked}
                    onChange={e => setDynamicKycForm({ ...dynamicKycForm, panMasked: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white font-mono text-sm uppercase"
                  />
                </div>
              )}

              {(identityRequirements?.requireTargetExam || (isGovernment && !identityRequirements)) && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Target Competitive Exam *
                  </label>
                  <select
                    value={dynamicKycForm.targetExam}
                    onChange={e => setDynamicKycForm({ ...dynamicKycForm, targetExam: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold"
                  >
                    {['UPSC', 'SSC CGL', 'SSC CHSL', 'Banking (IBPS/SBI)', 'Railways (RRB)', 'State PSC', 'MPSC', 'RPSC', 'JPSC', 'Defence (NDA/CDS)', 'NEET', 'IIT-JEE', 'NET/JRF', 'GATE', 'CAT/MBA', 'Other'].map(exam => (
                      <option key={exam} value={exam}>{exam}</option>
                    ))}
                  </select>
                </div>
              )}

              {identityRequirements?.requireCollegeName && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    College / University Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={dynamicKycForm.collegeName}
                    onChange={e => setDynamicKycForm({ ...dynamicKycForm, collegeName: e.target.value })}
                    placeholder="e.g. SGSITS, DAVV, IIT Indore"
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm"
                  />
                </div>
              )}

              {identityRequirements?.customFields && identityRequirements.customFields.map((cf, idx) => (
                <div key={idx}>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {cf.label} {cf.required && '*'}
                  </label>
                  <input
                    type={cf.type || 'text'}
                    required={cf.required}
                    value={dynamicKycForm.customFields[cf.name] || ''}
                    onChange={e => setDynamicKycForm({
                      ...dynamicKycForm,
                      customFields: { ...dynamicKycForm.customFields, [cf.name]: e.target.value }
                    })}
                    placeholder={`Enter ${cf.label}`}
                    className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-slate-900 dark:text-white text-sm"
                  />
                </div>
              ))}

              {dynamicKycError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                  {dynamicKycError}
                </div>
              )}

              <p className="text-[10px] text-slate-400 text-center">
                🔒 Privacy-first verification: sensitive fields are stored masked to protect your identity.
              </p>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-xs shadow-lg shadow-violet-600/25 transition cursor-pointer"
              >
                Confirm Identity &amp; Continue to Booking →
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── STUDENT GRIEVANCE & COMPLAINT MODAL ── */}
      {showComplaintModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0c1120] border border-indigo-500/30 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative">
            <button
              onClick={() => setShowComplaintModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white text-lg font-bold"
            >
              ✕
            </button>

            <div className="text-center mb-5">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-3 text-xl font-bold">
                📢
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                File a Complaint / Report Facility Issue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Your report will be sent directly to the library warden &amp; management dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmitComplaint} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  1. Issue Category *
                </label>
                <select
                  value={complaintCategory}
                  onChange={e => setComplaintCategory(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold"
                >
                  <option value="AC_COOLING">❄️ AC &amp; Temperature Control</option>
                  <option value="WIFI_INTERNET">📶 Wi-Fi &amp; Internet Speed</option>
                  <option value="CLEANLINESS">🧹 Cleanliness &amp; Hygiene</option>
                  <option value="NOISE_DISTURBANCE">🤫 Noise &amp; Disturbances</option>
                  <option value="FACILITIES">⚡ Power Sockets &amp; Facilities</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  2. Priority Level *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setComplaintPriority('LOW')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      complaintPriority === 'LOW'
                        ? 'bg-slate-200 dark:bg-slate-800 border-slate-400 text-slate-800 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    Low
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplaintPriority('NORMAL')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      complaintPriority === 'NORMAL'
                        ? 'bg-amber-500/15 border-amber-500 text-amber-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setComplaintPriority('HIGH')}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      complaintPriority === 'HIGH'
                        ? 'bg-rose-500/15 border-rose-500 text-rose-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    🔥 High / Urgent
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  3. Detailed Description of Issue *
                </label>
                <textarea
                  required
                  rows={3}
                  value={complaintDescription}
                  onChange={e => setComplaintDescription(e.target.value)}
                  placeholder="e.g. AC near Desk A3 is blowing hot air or Wi-Fi speed dropping below 2Mbps..."
                  className="w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Anonymous Submission Checkbox */}
              <label className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={complaintIsAnonymous}
                  onChange={e => setComplaintIsAnonymous(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                />
                <div>
                  <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    🎭 Submit Anonymously
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal leading-tight mt-0.5">
                    Hide your identity &amp; name from library owner/warden while reporting facility issues.
                  </span>
                </div>
              </label>

              {complaintMsg && (
                <div className={`p-3 rounded-xl text-xs font-bold border ${
                  complaintMsg.includes('submitted')
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                }`}>
                  {complaintMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={complaintSubmitting}
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow-lg shadow-indigo-500/20 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {complaintSubmitting ? 'Submitting Report...' : '📢 Submit Complaint Ticket →'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: EMERGENCY VIP GUEST SEAT ALLOCATION ── */}
      {showEmergencyGuestModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-amber-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500 text-slate-950">
                  ⚡ Emergency Seat Allocation
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white font-headers mt-1">
                  Reserve Seat {emergencyGuestSeat?.seatCode} as Emergency Guest
                </h3>
              </div>
              <button
                onClick={() => setShowEmergencyGuestModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEmergencyGuestSubmit} className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed">
                Notice: For Emergency Seats, enter Person Name &amp; Official Designation (No Student ID or Aadhaar required).
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Person Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={emergencyGuestName}
                  onChange={e => setEmergencyGuestName(e.target.value)}
                  placeholder="e.g. Dr. Rajesh Sharma"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Official Designation / Role *
                </label>
                <input
                  type="text"
                  required
                  value={emergencyGuestDesignation}
                  onChange={e => setEmergencyGuestDesignation(e.target.value)}
                  placeholder="e.g. Visiting Professor / Guest Speaker / VIP Inspector"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEmergencyGuestModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold shadow-md transition cursor-pointer"
                >
                  Confirm Emergency Seat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: 40-MIN VISITOR PASS / CIRCULATION VISIT ── */}
      {showVisitorModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-violet-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-violet-600 text-white">
                  🎟️ 40-Min Visitor Pass
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white font-headers mt-1">
                  Request Visit to {library?.name || 'Library'}
                </h3>
              </div>
              <button
                onClick={() => setShowVisitorModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-violet-800 dark:text-violet-300 text-[11px] leading-relaxed">
              ⏱️ <strong>40-Minute Circulation Visit:</strong> This allows you to enter the library front desk for physical book issue, return, enquiry, or document collection without booking a full study desk.
            </div>

            {visitorPassResult ? (
              <div className="space-y-4 text-center py-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center text-3xl mx-auto border border-emerald-500/20">
                  🎉
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Visitor Pass Requested!
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {visitorPassResult.message || 'Awaiting owner/warden approval at the desk.'}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-left space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-bold text-amber-500 uppercase">{visitorPassResult.status || 'PENDING_APPROVAL'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Duration:</span>
                    <span className="font-bold text-violet-500">{visitorPassResult.timeLimitMinutes || 40} Minutes</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Purpose:</span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">{visitorPassResult.purpose || visitorPurpose}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowVisitorModal(false);
                      setVisitorPassResult(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/student/dashboard?tab=passes')}
                    className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-xs shadow-md transition cursor-pointer"
                  >
                    View in Dashboard →
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {((library?.libraryCategory || library?.library_category || 'PRIVATE').toUpperCase() === 'PRIVATE') ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={privateVisitorName}
                        onChange={(e) => setPrivateVisitorName(e.target.value)}
                        placeholder="e.g. John Doe"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Contact Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={privateVisitorContact}
                        onChange={(e) => setPrivateVisitorContact(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={privateVisitorEmail}
                        onChange={(e) => setPrivateVisitorEmail(e.target.value)}
                        placeholder="e.g. john@example.com"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Select Purpose of Visit *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'CIRCULATION', label: '📖 Book Issue / Return' },
                          { id: 'ENQUIRY_INSPECTION', label: '🔍 Facility Enquiry' },
                          { id: 'DOCUMENT_SUBMISSION', label: '📄 Document Drop' },
                          { id: 'GENERAL_VISIT', label: '👥 Meet Staff / Visit' },
                        ].map(p => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setVisitorPurpose(p.id)}
                            className={`p-2.5 rounded-xl border text-left font-bold transition text-xs ${
                              visitorPurpose === p.id
                                ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Notes / Query (Optional)
                      </label>
                      <input
                        type="text"
                        value={visitorNotes}
                        onChange={(e) => setVisitorNotes(e.target.value)}
                        placeholder="e.g. Want to return Java book #BK-102"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowVisitorModal(false)}
                    className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={visitorLoading}
                    onClick={handleBookVisitorPass}
                    className="flex-1 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold shadow-md transition disabled:opacity-50 cursor-pointer"
                  >
                    {visitorLoading ? 'Submitting...' : 'Submit Request →'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

