import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import { api } from '../lib/api';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { supabase } from '../lib/supabase';
import Navbar from '../components/Navbar';
import StudentSidebar from '../components/StudentSidebar';

interface StudentBooking {
  id: string;
  booking_reference: string;
  pass_type: string;
  amount_paid: number;
  locker_fee: number;
  valid_from: string;
  valid_until: string;
  checked_in_at?: string;
  completed_at?: string;
  actual_hours?: number;
  status: string;
  owner_confirmation_status: string;
  qr_payload_hash: string;
  seat_code: string;
  locker_code?: string;
  library_name: string;
  library_id?: string;
  locality?: string;
  city?: string;
  dispute_resolution_status?: string;
  is_temporarily_out?: boolean;
  stepped_out_at?: string;
  stepped_out_reason?: string;
  max_away_minutes?: number;
  temp_out_return_code?: string;
  reduced_by_minutes?: number;
}

interface WalletData {
  balance: number;
  fineOwed: number;
  hasOutstandingFine: boolean;
  fineNotice?: string | null;
}

interface WalletTx {
  id: string;
  delta: number;
  reason: string;
  reference_booking_id?: string;
  created_at: string;
}

export default function StudentDashboardPage() {
  const { i18n } = useTranslation();
  const { resolvedTheme } = useTheme();
  const isHi = i18n.language?.startsWith('hi');
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'bookings' | 'passes' | 'wallet' | 'books' | 'libraries' | 'privacy' | 'active' | 'complaints' | 'waitlists'>('dashboard');
  const [bookingSubTab, setBookingSubTab] = useState<'Upcoming' | 'Now' | 'Past' | 'Cancelled'>('Upcoming');
  const [actionBooking, setActionBooking] = useState<StudentBooking | null>(null);
  const [myQueueEntry, setMyQueueEntry] = useState<any | null>(null);
  const [nowTick, setNowTick] = useState<number>(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && ['dashboard', 'bookings', 'passes', 'wallet', 'books', 'libraries', 'privacy', 'active', 'complaints', 'waitlists'].includes(tab)) {
      setActiveTab(tab as any);
    }
  }, [searchParams]);
  const [bookings, setBookings] = useState<StudentBooking[]>([]);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [topupLoading, setTopupLoading] = useState(false);

  // Temporary Out State
  const [showTempOutModal, setShowTempOutModal] = useState(false);
  const [tempOutReason, setTempOutReason] = useState('LUNCH_BREAK');
  const [tempOutNotes, setTempOutNotes] = useState('');
  const [tempOutSubmitting, setTempOutSubmitting] = useState(false);

  // Reduce Time State
  const [showReduceTimeModal, setShowReduceTimeModal] = useState(false);
  const [reduceMinutes, setReduceMinutes] = useState(30);
  const [reduceSubmitting, setReduceSubmitting] = useState(false);

  // User dynamic profile state
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('');
  const [currentUserName, setCurrentUserName] = useState<string>('Student');
  const [myInstitution, setMyInstitution] = useState<any>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.email) {
        setCurrentUserEmail(session.user.email);
        const name = session.user.user_metadata?.full_name || session.user.email.split('@')[0];
        setCurrentUserName(name);
      }
    });
  }, []);

  const profile = { 
    name: currentUserName, 
    full_name: currentUserName, 
    avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(currentUserName)}` 
  };
  const userEmail = currentUserEmail || myInstitution?.userEmail || "student@iitbhilai.ac.in";
  const getGreeting = () => "Welcome back";
  const savedLibraries: any[] = [];
  const mockWaitlists: any[] = [];

  const mockPayments: any[] = [];

  const mockComplaintsList: any[] = [];

  const mockBooksLoan: any[] = [];
  const formatTime = (d: string) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const formatDate = (d: string) => new Date(d).toLocaleDateString();
  const formatSmartDateLabel = (d: string) => {
    const target = new Date(d);
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
    const diffDays = Math.round((targetStart - todayStart) / 86400000);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays === -1) return 'Yesterday';
    return target.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const formatCountdown = (diffMs: number) => {
    if (diffMs <= 0) return '00:00';
    const totalMins = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMins / (60 * 24));
    const hrs = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `${days}d ${hrs}h`;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };
  const setSelectedBooking = (b: any) => {};
  const setShowTimelineModal = (v: boolean) => {};
  const setShowExtensionModal = (v: boolean) => {};
  const setVisitorLibId = (v: string) => {};

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [vacateTokenMap, setVacateTokenMap] = useState<Record<string, string>>({});
  const [generatingTokenId, setGeneratingTokenId] = useState<string | null>(null);

  const [studentStats, setStudentStats] = useState<any | null>(null);
  const [visitorRequests, setVisitorRequests] = useState<any[]>([]);
  const [pendingVacateRequests, setPendingVacateRequests] = useState<any[]>([]);
  const [dataAccessLogs, setDataAccessLogs] = useState<any[]>([]);
  const [rebookCheckMap, setRebookCheckMap] = useState<Record<string, any>>({});
  const [checkingRebookId, setCheckingRebookId] = useState<string | null>(null);

  // New Visitor Pass Request from Dashboard State
  const [showDashboardVisitorModal, setShowDashboardVisitorModal] = useState(false);
  const [dashVisitorLibId, setDashVisitorLibId] = useState('');
  const [dashVisitorPurpose, setDashVisitorPurpose] = useState('CIRCULATION');
  const [dashVisitorLoading, setDashVisitorLoading] = useState(false);
  const [allLibraries, setAllLibraries] = useState<any[]>([]);

  const [vacatingSelfId, setVacatingSelfId] = useState<string | null>(null);
  const [selectedTimelineId, setSelectedTimelineId] = useState<string | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<any[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [bookLoans, setBookLoans] = useState<any[]>([]);
  const [myLibraries, setMyLibraries] = useState<any[]>([]);
  const [librariesLoading, setLibrariesLoading] = useState(false);
  const [selectedBooksLibraryId, setSelectedBooksLibraryId] = useState<string>('');
  const [libraryBooks, setLibraryBooks] = useState<any[]>([]);
  const [libraryBooksLoading, setLibraryBooksLoading] = useState(false);
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [bookCategoryFilter, setBookCategoryFilter] = useState('ALL');

  // Top-Up / Session Extension Modal State
  const [topupBooking, setTopupBooking] = useState<StudentBooking | null>(null);
  const [topupMinutes, setTopupMinutes] = useState<number>(60);
  const [topupAlternatives, setTopupAlternatives] = useState<any | null>(null);
  const [extendOptions, setExtendOptions] = useState<any | null>(null);
  const [selectedAltSeatId, setSelectedAltSeatId] = useState<string | null>(null);

  // Complaints / Support State
  const [myComplaints, setMyComplaints] = useState<any[]>([]);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintForm, setComplaintForm] = useState({
    libraryId: '', category: 'FACILITY', description: '', priority: 'NORMAL'
  });
  const [complaintSubmitting, setComplaintSubmitting] = useState(false);

  const fetchComplaints = async () => {
    try {
      const { data } = await api.get('/api/v1/students/me/complaints');
      if (data?.success) setMyComplaints(data.data);
    } catch (err) {
      console.error('Error fetching complaints:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'complaints') {
      fetchComplaints();
    }
  }, [activeTab]);

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintForm.libraryId) return alert('Please select a library.');
    if (!complaintForm.description.trim()) return alert('Description is required.');
    
    setComplaintSubmitting(true);
    try {
      const { data } = await api.post('/api/v1/complaints', {
        libraryId: complaintForm.libraryId,
        category: complaintForm.category,
        description: complaintForm.description,
        priority: complaintForm.priority,
        scope: 'LIBRARY_SPECIFIC',
        isAnonymous: false
      });
      if (data?.success) {
        alert('Support ticket raised successfully!');
        setShowComplaintModal(false);
        fetchComplaints();
      } else {
        alert(data?.message || 'Failed to submit complaint.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit complaint.');
    } finally {
      setComplaintSubmitting(false);
    }
  };

  const handleOpenTopup = async (b: StudentBooking) => {
    setTopupBooking(b);
    setTopupMinutes(60);
    setSelectedAltSeatId(null);
    setTopupLoading(true);
    try {
      const [altRes, extRes] = await Promise.allSettled([
        api.get(`/api/v1/bookings/${b.id}/topup-alternatives`),
        api.get(`/api/v1/bookings/${b.id}/extend-options`)
      ]);
      if (altRes.status === 'fulfilled' && altRes.value.data?.success) {
        setTopupAlternatives(altRes.value.data.data);
      } else {
        setTopupAlternatives(null);
      }
      if (extRes.status === 'fulfilled' && extRes.value.data?.success && extRes.value.data.data) {
        setExtendOptions(extRes.value.data.data);
        if (extRes.value.data.data.recommendedExtensionMinutes) {
          setTopupMinutes(extRes.value.data.data.recommendedExtensionMinutes);
        }
      } else {
        setExtendOptions(null);
      }
    } catch {
      setTopupAlternatives(null);
    } finally {
      setTopupLoading(false);
    }
  };

  const handleConfirmTopup = async () => {
    if (!topupBooking) return;
    setTopupLoading(true);
    const maxAllowed = extendOptions?.maxExtendMinutes ?? 240;
    const needsOwnerApproval = maxAllowed <= 0 || topupMinutes > maxAllowed;
    try {
      if (needsOwnerApproval) {
        const { data } = await api.post(`/api/v1/bookings/${topupBooking.id}/request-extend`, {
          additionalMinutes: topupMinutes,
          reason: `Student requested +${topupMinutes} min extension beyond automatic cap`
        });
        if (data?.success) {
          alert(`📩 Extension request (+${topupMinutes} min) sent to the library owner for approval!`);
          setTopupBooking(null);
          fetchDashboard();
        } else {
          alert(data?.message || 'Failed to send extension request.');
        }
      } else {
        const { data } = await api.post(`/api/v1/bookings/${topupBooking.id}/topup`, {
          additionalMinutes: topupMinutes,
          newSeatId: selectedAltSeatId || undefined,
          paymentMethod: 'WALLET'
        });
        if (data?.success) {
          alert(`⚡ Session successfully extended by ${topupMinutes} minutes!`);
          setTopupBooking(null);
          fetchDashboard();
        } else {
          alert(data?.message || 'Failed to extend session.');
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Error extending session.');
    } finally {
      setTopupLoading(false);
    }
  };

  const handleGenerateVacateToken = async (bookingId: string) => {
    setGeneratingTokenId(bookingId);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/vacate-token`, {});
      if (data?.success) {
        setVacateTokenMap(prev => ({ ...prev, [bookingId]: data.data.vacateToken }));
      } else {
        alert(data?.message || 'Unable to generate token. Is your seat IN_USE?');
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Error generating vacate token.');
    } finally {
      setGeneratingTokenId(null);
    }
  };

  const handleVacateSelf = async (bookingId: string) => {
    const confirmVacate = window.confirm('Are you sure you want to self-vacate this session now? Your seat will be immediately released.');
    if (!confirmVacate) return;

    setVacatingSelfId(bookingId);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/vacate-self`, {});
      if (data?.success) {
        alert('✅ Self-vacate completed! Your seat is now vacant and available.');
        fetchDashboard();
      }
    } catch (e: any) {
      alert(e.response?.data?.message || e.response?.data?.error || 'Failed to self-vacate.');
    } finally {
      setVacatingSelfId(null);
    }
  };

  const handleTemporaryOut = async (bookingId: string) => {
    setTempOutSubmitting(true);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/temporary-out`, {
        reason: tempOutReason,
        notes: tempOutNotes,
        maxAwayMinutes: 45
      });
      if (data?.success) {
        const code = data?.data?.returnCode ? `\n\n🔑 4-Digit Step-In Code: ${data.data.returnCode}\nPresent this code at the library desk/gate when you return.` : '';
        alert(`⚠️ Temporary out marked (${tempOutReason}). Please return within 45 minutes to prevent seat release.${code}`);
        setShowTempOutModal(false);
        fetchDashboard();
      } else {
        alert(data?.message || 'Failed to mark temporary out.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error marking temporary out.');
    } finally {
      setTempOutSubmitting(false);
    }
  };

  const handleReturnBack = async (bookingId: string) => {
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/return-back`, {});
      if (data?.success) {
        alert('✅ Welcome back! Your seat status is active.');
        fetchDashboard();
      } else {
        alert(data?.message || 'Failed to return back.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error returning back.');
    }
  };

  const handleReduceTime = async (bookingId: string) => {
    setReduceSubmitting(true);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/reduce-time`, {
        reduceMinutes,
        reason: 'Student early departure'
      });
      if (data?.success) {
        alert(`⚡ Booking shortened by ${reduceMinutes} minutes. Seat slot released for waiting students!`);
        setShowReduceTimeModal(false);
        fetchDashboard();
      } else {
        alert(data?.message || 'Failed to reduce booking time.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error reducing booking time.');
    } finally {
      setReduceSubmitting(false);
    }
  };

  const handleViewTimeline = async (bookingId: string) => {
    setSelectedTimelineId(bookingId);
    setLoadingTimeline(true);
    try {
      const { data } = await api.get(`/api/v1/bookings/${bookingId}/timeline`);
      if (data?.success) {
        setTimelineEvents(data.data || []);
      }
    } catch (e) {
      setTimelineEvents([]);
    } finally {
      setLoadingTimeline(false);
    }
  };

  const [activeCirculationVisit, setActiveCirculationVisit] = useState<any | null>(null);

  const handleStudentRequestExit = async (visitorId: string) => {
    try {
      const { data } = await api.post(`/api/v1/students/me/circulation-visits/${visitorId}/request-exit`, {});
      if (data?.success) {
        alert('Exit request submitted! Owner has received approval notification with your Institute ID.');
        fetchDashboard();
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to submit exit request.');
    }
  };

  const handleRespondVacateRequest = async (requestId: string, decision: 'ACCEPT' | 'DECLINE') => {
    try {
      const { data } = await api.post(`/api/v1/bookings/vacate-requests/${requestId}/respond`, { decision });
      if (data?.success) {
        alert(decision === 'ACCEPT' ? '✅ You accepted the vacate request and released your seat.' : 'Declined vacate request.');
        fetchDashboard();
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to respond to vacate request.');
    }
  };

  const handleRebookCheck = async (b: StudentBooking) => {
    setCheckingRebookId(b.id);
    try {
      const { data } = await api.get(`/api/v1/students/me/bookings/${b.id}/rebook-check`);
      if (data?.success && data.data) {
        setRebookCheckMap(prev => ({ ...prev, [b.id]: data.data }));
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Error checking rebook availability.');
    } finally {
      setCheckingRebookId(null);
    }
  };

  const handleDashboardVisitorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashVisitorLibId) {
      alert('Please select a library.');
      return;
    }
    setDashVisitorLoading(true);
    try {
      const { data } = await api.post(`/api/v1/students/me/libraries/${dashVisitorLibId}/visitor-passes`, {
        purpose: dashVisitorPurpose
      });
      if (data?.success) {
        alert('✓ Visitor pass request submitted! Awaiting owner/warden approval.');
        setShowDashboardVisitorModal(false);
        fetchDashboard();
      } else {
        alert(data?.message || 'Failed to submit visitor pass request.');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error submitting visitor pass request.');
    } finally {
      setDashVisitorLoading(false);
    }
  };

  const [reservedPass, setReservedPass] = useState<any | null>(null);

  const handleReservedCheckOut = async () => {
    if (!reservedPass?.enrollment_id) return;
    const confirmCheckOut = window.confirm('Are you sure you want to check out for today? Your monthly seat remains reserved for you, but will be marked vacant for the rest of today.');
    if (!confirmCheckOut) return;
    try {
      const { data } = await api.post('/api/v1/partner/private-libraries/reserved-attendance/check-out', {
        enrollmentId: reservedPass.enrollment_id
      });
      if (data?.success || data?.status === 'CHECKED_OUT') {
        alert('✓ Self check-out successful! Seat marked vacant for today.');
        fetchDashboard();
      }
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to check out.');
    }
  };

  const fetchDashboard = async () => {
    try {
      const [dashRes, walletRes, txRes, loansRes, visitRes, statsRes, vReqRes, pVacRes, logsRes, allLibsRes, resPassRes, myInstRes, myLibsRes, queueRes] = await Promise.allSettled([
        api.get('/api/v1/student/dashboard'),
        api.get('/api/v1/students/me/wallet'),
        api.get('/api/v1/students/me/wallet/transactions'),
        api.get('/api/v1/students/me/book-loans'),
        api.get('/api/v1/students/me/circulation-visits/active'),
        api.get('/api/v1/students/me/stats'),
        api.get('/api/v1/students/me/visitor-requests'),
        api.get('/api/v1/students/me/pending-vacate-requests'),
        api.get('/api/v1/students/me/data-access-log'),
        api.get('/api/v1/libraries/all'),
        api.get('/api/v1/student/reserved-pass'),
        api.get('/api/v1/students/me/my-institution'),
        api.get('/api/v1/students/me/my-libraries'),
        api.get('/api/v1/students/me/queue-status')
      ]);

      if (queueRes && queueRes.status === 'fulfilled' && queueRes.value.data?.success && queueRes.value.data?.data?.id) {
        setMyQueueEntry(queueRes.value.data.data);
      } else {
        setMyQueueEntry(null);
      }

      if (myInstRes && myInstRes.status === 'fulfilled' && myInstRes.value.data?.success) {
        setMyInstitution(myInstRes.value.data.data);
      }
      if (myLibsRes && myLibsRes.status === 'fulfilled' && myLibsRes.value.data?.success) {
        setMyLibraries(myLibsRes.value.data.data || []);
      }

      if (dashRes.status === 'fulfilled' && dashRes.value.data?.success) {
        setBookings(dashRes.value.data.data.bookings || []);
      }
      if (walletRes.status === 'fulfilled' && walletRes.value.data?.success) {
        setWallet(walletRes.value.data.data);
      }
      if (txRes.status === 'fulfilled' && txRes.value.data?.success) {
        setTransactions(txRes.value.data.data);
      }
      if (loansRes.status === 'fulfilled' && loansRes.value.data?.success) {
        setBookLoans(loansRes.value.data.data || []);
      }
      if (visitRes.status === 'fulfilled' && visitRes.value.data?.success) {
        const vData = visitRes.value.data.data;
        if (vData && vData.visitor_id) {
          setActiveCirculationVisit(vData);
        } else {
          setActiveCirculationVisit(null);
        }
      }
      if (statsRes.status === 'fulfilled' && statsRes.value.data?.success) {
        setStudentStats(statsRes.value.data.data);
      }
      if (vReqRes.status === 'fulfilled' && vReqRes.value.data?.success) {
        setVisitorRequests(vReqRes.value.data.data || []);
      }
      if (pVacRes.status === 'fulfilled' && pVacRes.value.data?.success) {
        setPendingVacateRequests(pVacRes.value.data.data || []);
      }
      if (logsRes.status === 'fulfilled' && logsRes.value.data?.success) {
        setDataAccessLogs(logsRes.value.data.data || []);
      }
      if (allLibsRes.status === 'fulfilled' && allLibsRes.value.data?.success) {
        const libs = allLibsRes.value.data.data?.libraries || allLibsRes.value.data.data || [];
        if (Array.isArray(libs)) {
          setAllLibraries(libs);
        }
      }
      if (resPassRes.status === 'fulfilled' && resPassRes.value.data) {
        setReservedPass(resPassRes.value.data?.enrollment_id ? resPassRes.value.data : null);
      }
    } catch (e) {
      console.error('Error fetching dashboard:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleCancel = async (bookingId: string) => {
    const reason = prompt('Please state the reason for cancellation:');
    if (reason === null) return;
    if (!reason.trim()) {
      alert('Cancellation reason is required.');
      return;
    }

    setCancellingId(bookingId);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/cancel`, { reason });
      if (data?.success) {
        alert(`Booking cancelled. Refund: ₹${data.data.refundAmount} (${data.data.refundPct}%)`);
        fetchDashboard();
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Could not cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleDispute = async (bookingId: string) => {
    const reason = prompt('Please explain why this cancellation was fraudulent or incorrect:');
    if (reason === null) return;
    if (!reason.trim()) {
      alert('Dispute details are required.');
      return;
    }

    setDisputingId(bookingId);
    try {
      const { data } = await api.post(`/api/v1/bookings/${bookingId}/dispute`, { reason });
      if (data?.success) {
        alert(data.data.message);
        fetchDashboard();
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to file dispute.');
    } finally {
      setDisputingId(null);
    }
  };

  const totalHoursStudied = bookings.reduce((acc, b) => {
    if (!b.valid_from || !b.valid_until) return acc + 3;
    const start = new Date(b.valid_from).getTime();
    const end = new Date(b.valid_until).getTime();
    const diffHours = Math.max(1, Math.round((end - start) / (1000 * 60 * 60)));
    return acc + (isNaN(diffHours) ? 3 : diffHours);
  }, 0);

  const upcomingBookings = bookings
    .filter(b => b.status === 'BOOKED' && (!b.valid_until || new Date(b.valid_until).getTime() >= nowTick))
    .sort((a, b) => new Date(a.valid_from).getTime() - new Date(b.valid_from).getTime());
  const nowBookings = bookings
    .filter(b => b.status === 'IN_USE' || Boolean(b.is_temporarily_out))
    .sort((a, b) => new Date(a.valid_from).getTime() - new Date(b.valid_from).getTime());
  const pastBookings = bookings
    .filter(b => {
      const st = (b.status || '').toUpperCase();
      if (st === 'CANCELLED' || st === 'REMOVED') return false;
      const validUntilMs = b.valid_until ? new Date(b.valid_until).getTime() : 0;
      const isEndedByTime = st === 'BOOKED' && validUntilMs > 0 && validUntilMs < nowTick;
      const isPastStatus = ['COMPLETED', 'CHECKED_OUT', 'EXPIRED', 'NO_SHOW', 'RELEASED', 'AUTO_RELEASED', 'OVERSTAYED'].includes(st);
      return isPastStatus || isEndedByTime;
    })
    .sort((a, b) => new Date(b.valid_until || 0).getTime() - new Date(a.valid_until || 0).getTime());
  const cancelledBookings = bookings.filter(b => {
    const st = (b.status || '').toUpperCase();
    return st === 'CANCELLED' || st === 'REMOVED';
  });

  // ── Sidebar open/close state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // ── Near-me library search state
  const [nearbyLibraries, setNearbyLibraries] = useState<any[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [searchCity, setSearchCity] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationGranted, setLocationGranted] = useState(false);

  const fetchNearby = async (lat?: number, lng?: number, city?: string) => {
    setNearbyLoading(true);
    try {
      const params: any = {};
      if (lat && lng) { params.lat = lat; params.lng = lng; }
      else if (city) { params.city = city; }
      const { data } = await api.get('/api/v1/libraries/search', { params });
      if (data?.data?.libraries) setNearbyLibraries(data.data.libraries.slice(0, 8));
      else if (Array.isArray(data?.data)) setNearbyLibraries(data.data.slice(0, 8));
    } catch { setNearbyLibraries(allLibraries.slice(0, 8)); }
    finally { setNearbyLoading(false); }
  };

  // On mount: try GPS, fall back to registered city
  useEffect(() => {
    if (allLibraries.length > 0 && nearbyLibraries.length === 0) {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLocationGranted(true);
            fetchNearby(pos.coords.latitude, pos.coords.longitude);
          },
          () => {
            // GPS denied – show all libs
            setNearbyLibraries(allLibraries.slice(0, 8));
          },
          { timeout: 4000 }
        );
      } else {
        setNearbyLibraries(allLibraries.slice(0, 8));
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allLibraries]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationGranted(true);
        fetchNearby(pos.coords.latitude, pos.coords.longitude);
      },
      () => alert('Location access denied. Please enable it from browser settings.')
    );
  };

  const navigate = useNavigate();
  const handleSearch = () => {
    if (searchQuery.trim() || searchCity.trim()) {
      const q = searchQuery.trim() || searchCity.trim();
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/search');
    }
  };

  const greeting = () => {
    const h = new Date().getHours();
    if (isHi) {
      if (h < 12) return 'शुभ प्रभात';
      if (h < 17) return 'शुभ दोपहर';
      return 'शुभ संध्या';
    }
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0a0a0a] text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-300">
      <Navbar onToggleSidebar={() => setSidebarOpen(prev => !prev)} />

      <div className="flex flex-1 overflow-hidden">
        <StudentSidebar activeItemId={activeTab} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main className="flex-1 overflow-y-auto relative pb-24 md:pb-0">
          <div className="w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        


        {/* NAVIGATION TABS */}
        {/* TAB CONTENTS */}
        <div className="mt-2">
          
          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8 animate-fade-in">
              {/* HEADER / WELCOME SECTION */}
              <div className="bg-white dark:bg-gradient-to-r dark:from-[#111] dark:to-[#1a1a1a] rounded-3xl p-6 sm:p-8 shadow-sm border border-gray-100 dark:border-[#222] flex flex-col md:flex-row justify-between gap-6 relative overflow-hidden group">
                
                {/* Background Image for dark mode */}
                <div className="hidden dark:block absolute inset-0 opacity-30 bg-[url('https://images.unsplash.com/photo-1507842217343-583bb7270b66?q=80&w=1200&auto=format&fit=crop')] bg-cover bg-center mix-blend-overlay"></div>
                <div className="hidden dark:block absolute inset-0 bg-gradient-to-r from-[#111] via-[#111]/90 to-transparent"></div>
                
                <div className="absolute top-0 right-0 w-64 h-64 bg-[#ffdb4d] opacity-10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
                
                <div className="relative z-10 flex flex-col justify-center">
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">{getGreeting()},</p>
                  <h1 className="text-3xl sm:text-5xl font-black text-gray-900 dark:text-white tracking-tight mb-2 flex items-center gap-2">
                    {profile?.full_name || userEmail?.split('@')[0] || 'Student'} 👋
                  </h1>
                  <p className="text-sm text-gray-500 dark:text-gray-300 font-medium mt-1">Here's your library overview for today.</p>
                </div>
                
                <div className="relative z-10 w-full md:w-[320px]">
                  <div className="bg-white/80 dark:bg-[#111]/90 backdrop-blur-md border border-gray-200 dark:border-[#333] rounded-2xl p-4 shadow-xl">
                     <div className="flex justify-between items-center mb-3">
                        <h2 className="text-sm font-black text-gray-900 dark:text-white">Notifications</h2>
                        <button className="text-[10px] font-bold text-[#d4af37] hover:underline">View All</button>
                     </div>
                     <div className="space-y-2">
                        {bookings.length > 0 ? (
                          <div className="flex items-center gap-3 bg-emerald-50/50 dark:bg-emerald-900/10 p-2.5 rounded-xl border border-emerald-100/50 dark:border-emerald-900/30">
                             <div className="w-8 h-8 shrink-0 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 rounded-lg flex items-center justify-center text-sm">✅</div>
                             <div className="min-w-0">
                                <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">Seat {bookings[0].seat_code} Confirmed</h4>
                                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400 truncate">{bookings[0].library_name || 'Central Library - IIT Bhilai'}</p>
                             </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 bg-amber-50/50 dark:bg-amber-900/10 p-2.5 rounded-xl border border-amber-100/50 dark:border-amber-900/30">
                             <div className="w-8 h-8 shrink-0 bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-400 rounded-lg flex items-center justify-center text-sm">🏛️</div>
                             <div className="min-w-0">
                                <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">Ready to Book</h4>
                                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400 truncate">Book your reserved seat 3 days prior</p>
                             </div>
                          </div>
                        )}
                        <div className="flex items-center gap-3 bg-emerald-50/50 dark:bg-emerald-900/10 p-2.5 rounded-xl border border-emerald-100/50 dark:border-emerald-900/30">
                           <div className="w-8 h-8 shrink-0 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 rounded-lg flex items-center justify-center text-sm">💳</div>
                           <div className="min-w-0">
                              <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">Good Standing</h4>
                              <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 truncate">{wallet?.fineOwed ? `₹${wallet.fineOwed} Fine` : '₹0.00 Outstanding Dues'}</p>
                           </div>
                        </div>
                        <div className="flex items-center gap-3 bg-blue-50/50 dark:bg-blue-900/10 p-2.5 rounded-xl border border-blue-100/50 dark:border-blue-900/30">
                           <div className="w-8 h-8 shrink-0 bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 rounded-lg flex items-center justify-center text-sm">🎓</div>
                           <div className="min-w-0">
                              <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">Institutional Access Active</h4>
                              <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400 truncate">100% Free Campus Study Pass</p>
                           </div>
                        </div>
                     </div>
                  </div>
                </div>
              </div>
              
              {/* STATS GLANCE */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                 <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 flex flex-col hover:border-[#ffdb4d] transition group cursor-pointer shadow-sm" onClick={() => setActiveTab('bookings')}>
                    <div className="flex items-center gap-3 mb-4">
                       <div className="w-10 h-10 rounded-xl bg-[#ffdb4d]/20 text-[#d4af37] flex items-center justify-center text-lg shrink-0">📅</div>
                       <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">My Bookings</h3>
                    </div>
                    <div className="text-3xl font-black text-gray-900 dark:text-white mb-4">{bookings.length}</div>
                    <div className="text-[#d4af37] text-xs font-bold flex items-center gap-1 group-hover:underline mt-auto">View All <span className="text-lg leading-none">&rarr;</span></div>
                 </div>
                 <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 flex flex-col hover:border-[#ffdb4d] transition group cursor-pointer shadow-sm" onClick={() => setActiveTab('wallet')}>
                    <div className="flex items-center gap-3 mb-4">
                       <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/20 text-rose-500 flex items-center justify-center text-lg shrink-0">💳</div>
                       <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">Dues</h3>
                    </div>
                    <div className="text-3xl font-black text-gray-900 dark:text-white mb-4">{wallet?.fineOwed ? `₹${wallet.fineOwed}` : '₹0'}</div>
                    <div className="text-[#d4af37] text-xs font-bold flex items-center gap-1 group-hover:underline mt-auto">{wallet?.fineOwed ? 'Pay Fine' : 'Good Standing'} <span className="text-lg leading-none">&rarr;</span></div>
                 </div>
                 <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 flex flex-col hover:border-[#ffdb4d] transition group cursor-pointer shadow-sm" onClick={() => navigate('/library/09e84007-a7c0-4a32-adc9-08fb71de126f')}>
                    <div className="flex items-center gap-3 mb-4">
                       <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/20 text-emerald-500 flex items-center justify-center text-lg shrink-0">🏛️</div>
                       <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">My Institution</h3>
                    </div>
                    <div className="text-3xl font-black text-gray-900 dark:text-white mb-4">1</div>
                    <div className="text-[#d4af37] text-xs font-bold flex items-center gap-1 group-hover:underline mt-auto">Central Library &rarr;</div>
                 </div>
                 <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 flex flex-col hover:border-[#ffdb4d] transition group cursor-pointer shadow-sm" onClick={() => setActiveTab('waitlists' as any)}>
                    <div className="flex items-center gap-3 mb-4">
                       <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/20 text-amber-500 flex items-center justify-center text-lg shrink-0">⏳</div>
                       <h3 className="font-bold text-gray-900 dark:text-white text-sm leading-tight">My Waitlists</h3>
                    </div>
                    <div className="text-3xl font-black text-gray-900 dark:text-white mb-4">{myQueueEntry ? 1 : mockWaitlists.length}</div>
                    <div className="text-[#d4af37] text-xs font-bold flex items-center gap-1 group-hover:underline mt-auto">View All <span className="text-lg leading-none">&rarr;</span></div>
                 </div>
              </div>

              {/* ACTION CARDS ROW */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                   {/* Current Booking */}
                  <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-6 flex flex-col justify-between shadow-sm">
                     <div className="flex justify-between items-center mb-6">
                        <h3 className="font-black text-gray-900 dark:text-white text-lg">Current Booking</h3>
                        <button onClick={() => setActiveTab('bookings')} className="text-xs font-bold text-[#d4af37] hover:underline">View All &rarr;</button>
                     </div>
                     {(nowBookings[0] || upcomingBookings[0] || bookings[0]) ? (() => {
                       const homeB = nowBookings[0] || upcomingBookings[0] || bookings[0];
                       const isChecked = homeB.status === 'IN_USE' || Boolean(homeB.checked_in_at);
                       const badgeLabel = isChecked
                         ? 'IN USE'
                         : new Date(homeB.valid_from).getTime() > nowTick
                         ? 'UPCOMING PASS'
                         : 'READY FOR CHECK-IN';
                       return (
                       <>
                         <div className="flex gap-4">
                            <div className="w-24 h-28 bg-[#161f33] rounded-xl border border-amber-500/30 flex flex-col items-center justify-center p-2 text-center shrink-0">
                              <span className="text-2xl mb-1">🏛️</span>
                              <span className="text-[10px] font-mono font-bold text-amber-300">IIT Bhilai</span>
                            </div>
                            <div className="flex-1">
                               <div className="inline-block px-2.5 py-1 bg-[#ffdb4d] text-black text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">{badgeLabel}</div>
                               <h4 className="font-black text-gray-900 dark:text-white text-xl mb-1">Seat {homeB.seat_code || 'S-01'}</h4>
                               <p className="text-xs font-medium text-gray-500 dark:text-gray-400 leading-tight mb-3">{homeB.library_name || 'Central Library - IIT Bhilai'}</p>
                               <div className="text-[11px] text-gray-500 dark:text-gray-400 font-bold space-y-1">
                                  <div className="flex items-center gap-1.5"><span className="opacity-70">⏱️</span> {homeB.valid_from ? formatTime(homeB.valid_from) : '08:00 AM'} - {homeB.valid_until ? formatTime(homeB.valid_until) : '12:00 PM'}</div>
                                  <div className="flex items-center gap-1.5"><span className="opacity-70">📅</span> {homeB.valid_from ? formatSmartDateLabel(homeB.valid_from) : 'Today'}</div>
                               </div>
                            </div>
                         </div>
                         <div className="grid grid-cols-2 gap-3 mt-6">
                            <button onClick={() => navigate(`/booking/${homeB.id}/confirmed`)} className="bg-[#ffdb4d] text-slate-950 py-2.5 rounded-xl text-xs font-bold hover:bg-[#f59e0b] transition shadow-sm cursor-pointer">Open Pass</button>
                            <button onClick={() => setActiveTab('bookings')} className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#333] text-gray-700 dark:text-gray-300 py-2.5 rounded-xl text-xs font-bold hover:bg-gray-50 dark:hover:bg-[#222] transition shadow-sm cursor-pointer">Details</button>
                         </div>
                       </>
                       );
                     })() : (
                       <div className="text-center py-6 flex flex-col items-center justify-center">
                         <span className="text-3xl mb-2">🎟️</span>
                         <h4 className="font-bold text-sm text-gray-900 dark:text-white">No active bookings</h4>
                         <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-4">Book your study seat at Central Library - IIT Bhilai</p>
                         <button onClick={() => navigate('/library/09e84007-a7c0-4a32-adc9-08fb71de126f')} className="px-5 py-2.5 rounded-xl bg-[#ffdb4d] text-slate-950 font-bold text-xs shadow-md">
                           + Book a Seat
                         </button>
                       </div>
                     )}
                  </div>

                                   {/* Upcoming Dues */}
                  <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-6 flex flex-col justify-between shadow-sm">
                     <div className="flex justify-between items-center mb-6">
                        <h3 className="font-black text-gray-900 dark:text-white text-lg">Upcoming Dues</h3>
                        <span className="text-xs font-bold text-emerald-500">Good Standing</span>
                     </div>
                     <div className="flex items-start gap-4 mb-5">
                        <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/30 text-emerald-500 flex items-center justify-center text-2xl shrink-0">✨</div>
                        <div>
                           <div className="text-3xl font-black text-gray-900 dark:text-white leading-none mb-2">
                             {wallet?.fineOwed ? `₹${wallet.fineOwed}` : '₹0'}
                           </div>
                           <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-0.5">
                             {wallet?.fineOwed ? 'Outstanding Library Fine' : 'No Outstanding Dues'}
                           </h4>
                           <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Central Library - IIT Bhilai</p>
                           <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">All Free Campus Passes Settled</p>
                        </div>
                     </div>
                     <button onClick={() => setActiveTab('wallet')} className="w-full bg-[#ffdb4d] hover:bg-[#e6c545] text-black py-3 rounded-xl text-sm font-bold transition shadow-sm mt-auto">
                       {wallet?.fineOwed ? 'Pay Fine' : 'View Wallet Balance'}
                     </button>
                  </div>

                 {/* My Waitlist */}
                 <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-6 flex flex-col justify-between shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                       <h3 className="font-black text-gray-900 dark:text-white text-lg">My Waitlist</h3>
                       <button onClick={() => setActiveTab('waitlists' as any)} className="text-xs font-bold text-[#d4af37] hover:underline">View All &rarr;</button>
                    </div>
                    {myQueueEntry ? (
                      <div className="flex items-start gap-4 mb-5">
                         <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/30 text-amber-500 flex items-center justify-center text-2xl shrink-0">⏳</div>
                         <div>
                            <div className="text-xl font-black text-gray-900 dark:text-white leading-tight mb-1">
                              {myQueueEntry.status === 'OFFERED' ? `Offered Seat ${myQueueEntry.offeredSeatCode || ''}` : `Queue #${myQueueEntry.queuePosition || 1}`}
                            </div>
                            <h4 className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-0.5">
                              {myQueueEntry.status} • {myQueueEntry.requestedDurationMinutes || 60}m ({myQueueEntry.seatPreference || 'ANY'})
                            </h4>
                         </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 py-6 text-slate-400 text-xs">
                         <span className="text-xl">✨</span> No active waitlist queues
                      </div>
                    )}
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-auto">You'll be notified when a seat is available.</p>
                 </div>
              </div>

              {/* LIBRARIES ROW */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                 {/* My Institution Study Hub */}
                 <div className="lg:col-span-2 space-y-5">
                    <div className="flex justify-between items-center">
                       <h2 className="text-xl font-bold text-gray-900 dark:text-white">My Institution Library</h2>
                       <button onClick={() => navigate('/library/09e84007-a7c0-4a32-adc9-08fb71de126f')} className="text-xs font-bold text-[#d4af37] hover:underline">Open Blueprint &rarr;</button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                       <div onClick={() => navigate('/library/09e84007-a7c0-4a32-adc9-08fb71de126f')} className="bg-white dark:bg-[#111] rounded-2xl border-2 border-[#d4af37]/40 dark:border-[#d4af37]/30 p-5 group cursor-pointer hover:border-[#ffdb4d] transition shadow-md flex flex-col justify-between">
                          <div>
                             <div className="flex items-center justify-between mb-3">
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                   100% Free Campus Pass
                                </span>
                                <span className="text-xs font-bold text-amber-500 font-mono">71 Seats</span>
                             </div>
                             <h3 className="font-extrabold text-gray-900 dark:text-white text-lg group-hover:text-[#d4af37] transition">Central Library - IIT Bhilai</h3>
                             <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">📍 Kutelabhatha, Bhilai • Permanent Campus</p>
                             <div className="flex items-center gap-2 mt-3 flex-wrap">
                                <span className="px-2 py-0.5 bg-gray-100 dark:bg-[#1a1a1a] text-gray-600 dark:text-gray-300 rounded text-[10px] font-bold border border-gray-200 dark:border-[#333]">Central AC</span>
                                <span className="px-2 py-0.5 bg-gray-100 dark:bg-[#1a1a1a] text-gray-600 dark:text-gray-300 rounded text-[10px] font-bold border border-gray-200 dark:border-[#333]">Luxury Sofas</span>
                                <span className="px-2 py-0.5 bg-gray-100 dark:bg-[#1a1a1a] text-gray-600 dark:text-gray-300 rounded text-[10px] font-bold border border-gray-200 dark:border-[#333]">Campus Wi-Fi</span>
                             </div>
                          </div>
                          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-[#222] flex justify-between items-center">
                             <span className="text-emerald-500 text-xs font-bold flex items-center gap-1.5"><span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span> 4 Shifts Active</span>
                             <span className="text-xs font-extrabold text-[#d4af37] group-hover:translate-x-1 transition-transform">Book a Seat &rarr;</span>
                          </div>
                       </div>
                       <div onClick={() => navigate('/search')} className="bg-white dark:bg-[#111] rounded-2xl border border-dashed border-gray-300 dark:border-[#333] p-5 group cursor-pointer hover:border-[#ffdb4d] transition shadow-sm flex flex-col items-center justify-center text-center">
                          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center text-2xl mb-3">🔍</div>
                          <h4 className="font-bold text-gray-900 dark:text-white text-sm mb-1">Explore More Libraries</h4>
                          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-[220px]">Browse public reading rooms & partner libraries</p>
                          <button className="mt-4 px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#222] text-xs font-bold text-gray-800 dark:text-gray-200 group-hover:bg-[#ffdb4d] group-hover:text-black transition">Open Search Explorer &rarr;</button>
                       </div>
                    </div>
                 </div>

                 {/* Campus Infrastructure Card */}
                 <div className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#333] rounded-3xl p-6 flex flex-col relative overflow-hidden shadow-sm mt-10 lg:mt-0">
                    <div className="flex justify-between items-center mb-6 relative z-10">
                       <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                         <span className="w-7 h-7 rounded-lg bg-black text-[#ffdb4d] flex items-center justify-center text-sm shadow-sm">🏛️</span>
                         Campus Study Infrastructure
                       </h3>
                    </div>
                    <div className="space-y-4 relative z-10 flex-1 text-xs">
                       <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/5">
                          <div className="font-extrabold text-gray-900 dark:text-white mb-0.5">Round Hall Blueprint Active</div>
                          <div className="text-slate-500 dark:text-slate-400">71 interactive spots: curved arc sofas, collaborative tables & silent pods.</div>
                       </div>
                       <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/5">
                          <div className="font-extrabold text-gray-900 dark:text-white mb-0.5">3-Day Prior Booking Window</div>
                          <div className="text-slate-500 dark:text-slate-400">Fair-share scheduling prevents long-term hoarding.</div>
                       </div>
                       <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-100 dark:border-white/5">
                          <div className="font-extrabold text-gray-900 dark:text-white mb-0.5">Late Night Shift Unlocked</div>
                          <div className="text-slate-500 dark:text-slate-400">12:00 AM – 06:00 AM nocturnal study shift available.</div>
                       </div>
                    </div>
                 </div>
              </div>

              {/* BOTTOM THREE COLUMNS */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                 {/* Libraries near you */}
                 <div className="space-y-4">
                    <div className="flex justify-between items-center">
                       <h3 className="font-bold text-gray-900 dark:text-white">Libraries near you</h3>
                       <button onClick={() => navigate('/search')} className="text-xs font-bold text-[#d4af37] hover:underline">View All &rarr;</button>
                    </div>
                    <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-4 flex gap-4 h-[300px] overflow-hidden shadow-sm">
                       <div className="w-1/3 bg-gray-100 dark:bg-[#1a1a1a] rounded-2xl overflow-hidden relative border border-gray-200 dark:border-[#222]">
                          {/* Fake Map */}
                          <img src="https://images.unsplash.com/photo-1524661135-423995f22d0b?q=80&w=400&auto=format&fit=crop" alt="Map" className="w-full h-full object-cover opacity-70 grayscale" />
                          <div className="absolute inset-0 flex items-center justify-center">
                             <div className="w-8 h-8 rounded-full bg-[#ffdb4d] border-4 border-white dark:border-[#111] shadow-lg flex items-center justify-center text-xs">📍</div>
                          </div>
                       </div>
                       <div className="flex-1 space-y-3 overflow-y-auto pr-1 hide-scrollbar">
                          {[
                            {name: 'Pragati Study Point', dist: '0.8 km', status: 'Open'},
                            {name: 'The Study Hub', dist: '1.2 km', status: 'Open'},
                            {name: 'Focus Library', dist: '1.5 km', status: 'Open'},
                            {name: 'Scholars Point', dist: '2.1 km', status: 'Closed'},
                          ].map((lib, i) => (
                             <div key={i} className="flex items-start gap-3 p-2.5 hover:bg-gray-50 dark:hover:bg-[#1a1a1a] rounded-xl transition cursor-pointer group">
                                <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-black border border-gray-200 dark:border-[#333] flex items-center justify-center shrink-0 group-hover:border-[#ffdb4d] transition text-sm shadow-sm">🏛️</div>
                                <div>
                                   <h4 className="font-bold text-xs text-gray-900 dark:text-white leading-tight mb-1.5">{lib.name}</h4>
                                   <div className="flex items-center gap-2 text-[10px] font-bold">
                                      <span className="text-gray-500 dark:text-gray-400">{lib.dist}</span>
                                      <span className="text-gray-300 dark:text-gray-600">•</span>
                                      <span className={lib.status === 'Open' ? 'text-emerald-500' : 'text-gray-400'}>{lib.status}</span>
                                   </div>
                                </div>
                             </div>
                          ))}
                       </div>
                    </div>
                 </div>

                 {/* Recommended for your exams */}
                 <div className="space-y-4">
                    <div className="flex justify-between items-center">
                       <h3 className="font-bold text-gray-900 dark:text-white">Recommended for your exams</h3>
                       <button onClick={() => navigate('/search')} className="text-xs font-bold text-[#d4af37] hover:underline">View All &rarr;</button>
                    </div>
                    <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 space-y-4 h-[300px] overflow-y-auto hide-scrollbar shadow-sm">
                       {[
                         {name: 'NCERT Corner', desc: 'Best for quick revision', rating: '4.7'},
                         {name: 'JEE Advanced Section', desc: 'Previous year papers available', rating: '4.6'},
                         {name: 'Quiet Study Zone', desc: 'Distraction free environment', rating: '4.8'},
                         {name: 'Mock Test Hub', desc: 'Exam simulated tables', rating: '4.9'},
                       ].map((lib, i) => (
                          <div key={i} className="flex items-start gap-4 p-3 hover:bg-gray-50 dark:hover:bg-[#1a1a1a] rounded-2xl transition cursor-pointer group">
                             <div className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-black border border-gray-200 dark:border-[#333] flex items-center justify-center shrink-0 group-hover:border-[#ffdb4d] transition text-xl shadow-sm">📖</div>
                             <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate leading-tight mb-1">{lib.name}</h4>
                                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">{lib.desc}</p>
                             </div>
                             <div className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1 shrink-0">
                                <span className="text-[#ffdb4d]">★</span> {lib.rating}
                             </div>
                          </div>
                       ))}
                    </div>
                 </div>

                 {/* Quick Actions */}
                 <div className="space-y-4 md:col-span-2 lg:col-span-1">
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                       <span className="text-[#d4af37]">⚡</span> Quick Actions
                    </h3>
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-4 lg:h-[300px] overflow-y-auto hide-scrollbar">
                       <button onClick={() => navigate('/search')} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] hover:border-[#ffdb4d] dark:hover:border-[#ffdb4d] p-4 sm:p-5 rounded-2xl flex items-center justify-between transition group shadow-sm">
                          <div className="flex items-center gap-3">
                             <span className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#1a1a1a] flex items-center justify-center group-hover:bg-[#ffdb4d]/20 group-hover:text-[#d4af37] transition text-lg">🔍</span>
                             <span className="font-bold text-sm text-gray-900 dark:text-white">Find Libraries</span>
                          </div>
                          <span className="text-gray-400 group-hover:text-[#d4af37] group-hover:translate-x-1 transition-transform font-black">&rarr;</span>
                       </button>
                       <button onClick={() => navigate('/search')} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] hover:border-[#ffdb4d] dark:hover:border-[#ffdb4d] p-4 sm:p-5 rounded-2xl flex items-center justify-between transition group shadow-sm">
                          <div className="flex items-center gap-3">
                             <span className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#1a1a1a] flex items-center justify-center group-hover:bg-[#ffdb4d]/20 group-hover:text-[#d4af37] transition text-lg">🎫</span>
                             <span className="font-bold text-sm text-gray-900 dark:text-white">Book a Seat</span>
                          </div>
                          <span className="text-gray-400 group-hover:text-[#d4af37] group-hover:translate-x-1 transition-transform font-black">&rarr;</span>
                       </button>
                       <button onClick={() => setActiveTab('wallet')} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] hover:border-[#ffdb4d] dark:hover:border-[#ffdb4d] p-4 sm:p-5 rounded-2xl flex items-center justify-between transition group shadow-sm">
                          <div className="flex items-center gap-3">
                             <span className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#1a1a1a] flex items-center justify-center group-hover:bg-[#ffdb4d]/20 group-hover:text-[#d4af37] transition text-lg">💳</span>
                             <span className="font-bold text-sm text-gray-900 dark:text-white">Pay Dues</span>
                          </div>
                          <span className="text-gray-400 group-hover:text-[#d4af37] group-hover:translate-x-1 transition-transform font-black">&rarr;</span>
                       </button>
                       <button onClick={() => setActiveTab('waitlists' as any)} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] hover:border-[#ffdb4d] dark:hover:border-[#ffdb4d] p-4 sm:p-5 rounded-2xl flex items-center justify-between transition group shadow-sm">
                          <div className="flex items-center gap-3">
                             <span className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#1a1a1a] flex items-center justify-center group-hover:bg-[#ffdb4d]/20 group-hover:text-[#d4af37] transition text-lg">⏳</span>
                             <span className="font-bold text-sm text-gray-900 dark:text-white">Join Waitlist</span>
                          </div>
                          <span className="text-gray-400 group-hover:text-[#d4af37] group-hover:translate-x-1 transition-transform font-black">&rarr;</span>
                       </button>
                    </div>
                 </div>
              </div>
            </div>
          )}

          {/* BOOKINGS TAB (Full Page View) */}
          {activeTab === 'bookings' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4 border-b border-gray-200 dark:border-white/10 pb-8 relative overflow-hidden">
                <div className="relative z-10">
                  <h1 className="text-4xl font-black text-gray-900 dark:text-white mb-2 tracking-tight">My Bookings</h1>
                  <p className="text-gray-500 dark:text-gray-400 text-sm">Your Memberships and bookings, each with its Pass.</p>
                </div>
                <div className="hidden md:block relative z-10">
                  <p className="font-[Caveat] text-[#d4af37] text-2xl leading-tight text-right rotate-[-5deg]">
                    Good<br/>Students<br/>Build<br/>Brighter<br/>Futures 💛
                  </p>
                </div>
              </div>

              <div className="flex overflow-x-auto hide-scrollbar gap-2 mb-8 bg-gray-100 dark:bg-transparent dark:border dark:border-white/10 p-1.5 rounded-2xl max-w-2xl mx-auto">
                {(['Upcoming', 'Now', 'Past', 'Cancelled'] as const).map((tab) => {
                  const count = tab === 'Upcoming'
                    ? upcomingBookings.length
                    : tab === 'Now'
                    ? nowBookings.length
                    : tab === 'Past'
                    ? pastBookings.length
                    : cancelledBookings.length;
                  return (
                  <button
                    key={tab}
                    onClick={() => setBookingSubTab(tab)}
                    className={`px-6 py-2.5 rounded-xl text-sm font-bold transition flex-1 flex items-center justify-center gap-2 cursor-pointer ${bookingSubTab === tab ? 'bg-[#ffdb4d] text-black shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-white/5'}`}
                  >
                    {tab === 'Upcoming' && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
                    {tab === 'Now' && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                    {tab === 'Past' && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                    {tab === 'Cancelled' && <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                    <span>{tab}</span>
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-black ${bookingSubTab === tab ? 'bg-black/15 text-black' : 'bg-black/5 dark:bg-white/10 text-gray-500 dark:text-gray-400'}`}>
                      {count}
                    </span>
                  </button>
                  );
                })}
              </div>

              {(() => {
                const filteredList = bookingSubTab === 'Upcoming'
                  ? upcomingBookings
                  : bookingSubTab === 'Now'
                  ? nowBookings
                  : bookingSubTab === 'Past'
                  ? pastBookings
                  : cancelledBookings;

                if (filteredList.length === 0) {
                  return (
                    <div className="border border-dashed border-gray-300 dark:border-[#444] rounded-3xl p-16 text-center max-w-4xl mx-auto">
                       <div className="relative inline-block mb-6">
                         <div className="w-24 h-24 bg-gray-100 dark:bg-[#1a1a1a] rounded-2xl border border-gray-200 dark:border-white/10 flex items-center justify-center text-4xl shadow-inner">
                           📅
                         </div>
                         <div className="absolute -bottom-3 -right-3 bg-[#ffdb4d] text-black w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-lg border-2 border-white dark:border-[#0a0a0a]">
                           🎟️
                         </div>
                       </div>
                       <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">No {bookingSubTab.toLowerCase()} bookings</h2>
                       <p className="text-gray-500 dark:text-gray-400 mb-8">Find a library and book a seat to get started.</p>
                       <button onClick={() => navigate('/search')} className="bg-[#ffdb4d] hover:bg-[#e6c545] text-black font-bold rounded-xl px-8 py-3 transition shadow-sm inline-flex items-center gap-2 cursor-pointer">
                         <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                         Book Another Seat
                       </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 gap-6 max-w-4xl mx-auto">
                    {filteredList.map((activeB) => {
                      const seatName = activeB?.seat_code || 'Seat';
                      const libName = activeB?.library_name || 'Central Library - IIT Bhilai';
                      const isAway = Boolean(activeB?.is_temporarily_out);
                      const isCheckedIn = activeB?.status === 'IN_USE' || Boolean(activeB?.checked_in_at);
                      const bookingId = activeB.id;
                      const startMs = activeB?.valid_from ? new Date(activeB.valid_from).getTime() : nowTick;
                      const endMs = activeB?.valid_until ? new Date(activeB.valid_until).getTime() : nowTick;
                      const isBeforeArrival = nowTick < startMs;
                      const isPast = bookingSubTab === 'Past' || activeB?.status === 'COMPLETED' || endMs < nowTick;
                      const isCancelled = bookingSubTab === 'Cancelled' || activeB?.status === 'CANCELLED';

                      const timeSpentMins = activeB?.checked_in_at
                        ? Math.max(0, Math.floor((Math.min(nowTick, endMs) - new Date(activeB.checked_in_at).getTime()) / 60000))
                        : 0;
                      const timeSpentFormatted = `${Math.floor(timeSpentMins / 60)}h ${timeSpentMins % 60}m`;

                      const timerLabel = isCancelled
                        ? 'STATUS'
                        : isPast
                        ? 'COMPLETED'
                        : isBeforeArrival
                        ? 'STARTS IN'
                        : 'TIME LEFT';
                      const timerValue = isCancelled
                        ? 'CANCELLED'
                        : isPast
                        ? `${Math.max(1, Math.round((endMs - startMs) / 3600000))}h`
                        : isBeforeArrival
                        ? formatCountdown(startMs - nowTick)
                        : formatCountdown(endMs - nowTick);

                      return (
                        <div key={bookingId} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-6 shadow-sm flex flex-col md:flex-row gap-6">
                          <div className="w-full md:w-32 h-32 bg-gray-100 dark:bg-black rounded-2xl border border-gray-200 dark:border-[#333] flex items-center justify-center overflow-hidden shrink-0">
                             <img src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(activeB?.qr_payload_hash || 'BOOKING_' + bookingId)}&color=${resolvedTheme === 'dark' ? 'ffffff' : '000000'}&bgcolor=${resolvedTheme === 'dark' ? '000000' : 'ffffff'}`} alt="QR Code" className="w-24 h-24" />
                          </div>
                          <div className="flex-1">
                            <div className="flex justify-between items-start mb-2 gap-3">
                              <div>
                                {isCancelled ? (
                                  <div className="inline-block px-2.5 py-1 bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">
                                    CANCELLED
                                  </div>
                                ) : isPast ? (
                                  <div className="inline-block px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">
                                    PAST SESSION
                                  </div>
                                ) : isAway ? (
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm animate-pulse">
                                    <span>⚠️</span> TEMPORARILY AWAY ({activeB?.stepped_out_reason?.replace('_', ' ') || 'BREAK'})
                                  </div>
                                ) : isCheckedIn ? (
                                  <div className="inline-block px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">
                                    IN USE (CHECKED IN)
                                  </div>
                                ) : isBeforeArrival ? (
                                  <div className="inline-block px-2.5 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">
                                    UPCOMING · AWAITING ARRIVAL
                                  </div>
                                ) : (
                                  <div className="inline-block px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-[9px] font-black uppercase tracking-widest rounded-md mb-2 shadow-sm">
                                    READY FOR CHECK-IN
                                  </div>
                                )}
                                <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                                  {seatName} <span className="text-gray-400 text-lg">· {libName}</span>
                                </h3>
                                <p className="text-xs font-mono text-gray-500 mt-0.5">
                                  Ref: <span className="font-bold text-gray-700 dark:text-gray-300">{activeB.booking_reference}</span>
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-0.5">Time Spent</p>
                                <p className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">⏱️ {timeSpentFormatted}</p>
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-0.5">{timerLabel}</p>
                                <p className="text-xl font-black text-[#d4af37]">{timerValue}</p>
                              </div>
                            </div>

                            {isAway && (
                              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl p-3 mb-4 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between">
                                <span>Stepped out for: <strong>{activeB?.stepped_out_reason?.replace('_', ' ')}</strong>. Please return within 45 minutes to prevent seat cancellation.</span>
                                <button onClick={() => handleReturnBack(bookingId)} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition cursor-pointer">
                                  I'm Back
                                </button>
                              </div>
                            )}

                            <p className="text-sm text-gray-600 dark:text-gray-300 font-semibold mb-4">
                              📅 {activeB?.valid_from ? formatSmartDateLabel(activeB.valid_from) : 'Today'},{' '}
                              {activeB?.valid_from ? formatTime(activeB.valid_from) : '08:00 AM'} – {activeB?.valid_until ? formatTime(activeB.valid_until) : '10:00 PM'}
                              {activeB?.reduced_by_minutes ? <span className="text-sky-500 text-xs ml-2 font-bold">(Shortened by {activeB.reduced_by_minutes}m)</span> : null}
                            </p>

                            <div className="flex flex-wrap gap-2.5">
                              {/* In-session options are strictly gated until entry check-in */}
                              {!isPast && !isCancelled && !isCheckedIn ? (
                                <div className="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-300 font-semibold flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    {isBeforeArrival
                                      ? `🔒 Check-in opens at ${formatSmartDateLabel(activeB.valid_from)} ${formatTime(activeB.valid_from)}. Entry controls (Step Out, Vacate, Reduce Time) unlock only after desk check-in.`
                                      : `📍 Seat reserved. Entry controls (Step Out, Vacate, Reduce Time) unlock once you scan the desk entry QR.`}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <Link
                                      to={`/booking/${bookingId}/confirmed`}
                                      className="px-2.5 py-1 rounded bg-[#ffdb4d] text-black text-[10px] font-black uppercase hover:bg-amber-400 transition"
                                    >
                                      Open Pass
                                    </Link>
                                    <button
                                      onClick={() => handleCancel(bookingId)}
                                      disabled={cancellingId === bookingId}
                                      className="px-2.5 py-1 rounded bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[10px] font-black uppercase cursor-pointer hover:bg-rose-500/25 disabled:opacity-50"
                                    >
                                      {cancellingId === bookingId ? 'Cancelling...' : 'Cancel Booking'}
                                    </button>
                                  </div>
                                </div>
                              ) : !isPast && !isCancelled && isCheckedIn ? (
                                <>
                                  {isAway ? (
                                    <div className="bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3">
                                      <span>🔑 Step-In Code: <strong className="text-base font-black tracking-widest text-amber-950 dark:text-[#ffdb4d]">{activeB.temp_out_return_code || '----'}</strong></span>
                                      <span className="text-[11px] font-medium opacity-85">Show at library gate to check back in</span>
                                    </div>
                                  ) : (
                                    <button onClick={() => { setActionBooking(activeB); setShowTempOutModal(true); }} className="bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer">
                                      🚶 Step Out (Temp)
                                    </button>
                                  )}

                                  <button onClick={() => { setActionBooking(activeB); setShowReduceTimeModal(true); }} className="bg-sky-50 dark:bg-sky-950/30 hover:bg-sky-100 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer" title="Shorten your booking if leaving early to free space for others">
                                    ⏳ Reduce Time
                                  </button>

                                  <button onClick={() => { setActionBooking(activeB); handleOpenTopup(activeB); }} className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#333] hover:border-gray-300 dark:hover:border-[#555] text-gray-700 dark:text-gray-300 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer">
                                    ⚡ Extend Stay
                                  </button>

                                  <button onClick={() => handleVacateSelf(bookingId)} className="bg-rose-50 dark:bg-rose-900/10 border border-rose-100 dark:border-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition ml-auto cursor-pointer">
                                    Vacate Seat
                                  </button>
                                </>
                              ) : (
                                <Link
                                  to={`/booking/${bookingId}/confirmed`}
                                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-[#333] text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition"
                                >
                                  View Pass Details →
                                </Link>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex justify-center mt-4">
                       <button onClick={() => navigate('/search')} className="text-gray-500 hover:text-gray-900 dark:hover:text-white font-bold text-sm underline transition flex items-center gap-2 cursor-pointer">
                         + Book Another Seat
                       </button>
                    </div>
                  </div>
                );
              })()}

              <div className="mt-8 border border-[#d4af37]/30 bg-[#ffdb4d]/5 rounded-2xl p-4 flex items-center gap-4 max-w-md mx-auto md:mx-0">
                 <img src={profile.avatar_url} alt="Avatar" className="w-12 h-12 rounded-full border-2 border-[#d4af37] bg-white" />
                 <div>
                    <h3 className="text-[10px] font-bold text-[#d4af37] tracking-widest uppercase mb-0.5">STUDENT · {profile.full_name}</h3>
                    <p className="text-xs text-gray-700 dark:text-gray-300">Every booking and Membership,<br/>with its Pass and what is left to pay.</p>
                 </div>
              </div>

            </div>
          )}

          {/* WAITLISTS TAB */}
          {activeTab === 'waitlists' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4 border-b border-gray-200 dark:border-white/10 pb-8 relative overflow-hidden">
                <div className="relative z-10">
                  <h1 className="text-4xl font-black text-gray-900 dark:text-white mb-2 tracking-tight">My Waitlists</h1>
                  <p className="text-gray-500 dark:text-gray-400 text-sm">Get notified when seats are available in your preferred libraries.</p>
                </div>
                <div className="hidden md:block relative z-10">
                  <p className="font-[Caveat] text-[#d4af37] text-2xl leading-tight text-right rotate-[-5deg]">
                    Good<br/>Students<br/>Build<br/>Brighter<br/>Futures 💛
                  </p>
                </div>
              </div>

              <div className="flex overflow-x-auto hide-scrollbar gap-3 mb-8 max-w-4xl pb-2">
                <span className="px-6 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 border bg-[#ffdb4d] text-black border-[#ffdb4d] shadow-sm">
                  Active Queue ({myQueueEntry ? 1 : 0})
                </span>
              </div>

              {myQueueEntry ? (
                <div className="max-w-4xl bg-white dark:bg-[#111] border-2 border-[#ffdb4d]/40 rounded-3xl p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#ffdb4d] text-black">
                        {myQueueEntry.status === 'OFFERED' ? `🎉 Seat Offered: ${myQueueEntry.offeredSeatCode}` : `⏳ Queue Position #${myQueueEntry.queuePosition || 1}`}
                      </span>
                      <h3 className="text-xl font-black text-gray-900 dark:text-white mt-2">
                        Active Library Waiting Queue Entry
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Preference: {myQueueEntry.seatPreference || 'ANY'} • Requested Duration: {myQueueEntry.requestedDurationMinutes || 60} mins
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {myQueueEntry.status === 'OFFERED' && (
                        <button
                          onClick={async () => {
                            try {
                              const { data } = await api.post(`/api/v1/queue/${myQueueEntry.id}/claim`, {});
                              if (data?.success) {
                                alert('🎉 Offered seat claimed!');
                                fetchDashboard();
                              }
                            } catch (err: any) {
                              alert(err?.response?.data?.message || 'Failed to claim seat offer.');
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Claim Seat {myQueueEntry.offeredSeatCode} →
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          try {
                            await api.delete(`/api/v1/queue/${myQueueEntry.id}`);
                            fetchDashboard();
                          } catch (err: any) {
                            alert(err?.response?.data?.message || 'Failed to leave queue.');
                          }
                        }}
                        className="px-4 py-2 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-bold hover:bg-rose-500/10 cursor-pointer"
                      >
                        Leave Queue
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-gray-300 dark:border-[#444] rounded-3xl p-16 text-center max-w-4xl mx-auto">
                   <div className="relative inline-block mb-6 text-6xl">⏳</div>
                   <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">No active waitlists</h2>
                   <p className="text-gray-500 dark:text-gray-400 mb-8">You are not currently in line for any libraries.</p>
                </div>
              )}

              {/* Bottom Card */}
              <div className="mt-8 bg-gray-50 dark:bg-black border border-gray-200 dark:border-[#222] rounded-3xl p-6 sm:p-8 max-w-4xl flex flex-col sm:flex-row items-center gap-6 overflow-hidden relative shadow-sm">
                 <div className="absolute top-0 right-0 w-64 h-full bg-gradient-to-l from-[#ffdb4d]/10 to-transparent pointer-events-none"></div>
                 <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 relative">
                    <svg className="w-full h-full text-[#d4af37]" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <div className="absolute bottom-1 right-1 bg-[#ffdb4d] text-black w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-gray-50 dark:border-black shadow-sm">
                      +
                    </div>
                 </div>
                 <div className="text-center sm:text-left flex-1 relative z-10">
                    <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white mb-1.5">Add more libraries to waitlist</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 sm:mb-0">Join the waitlist to get notified when seats are available.</p>
                 </div>
                 <button onClick={() => navigate('/search')} className="w-full sm:w-auto bg-[#ffdb4d] text-black px-6 py-3 rounded-xl font-bold text-sm hover:bg-[#e6c545] transition flex justify-center items-center gap-2 shadow-sm relative z-10">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    Browse Libraries
                 </button>
              </div>

            </div>
          )}

          {/* MY LIBRARIES TAB */}
          {activeTab === 'libraries' && (
            <div className="space-y-6">
              {/* SECTION 1: MY INSTITUTION (Case 1: Auto-linked for official institute email) */}
              <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-indigo-700/50">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-3 py-1 bg-indigo-500/30 border border-indigo-400/40 rounded-full text-xs font-semibold uppercase tracking-wider text-indigo-200">
                        🏫 My Institution
                      </span>
                      {myInstitution?.hasInstitution ? (
                        <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 rounded-full text-xs font-semibold flex items-center gap-1">
                          ✓ Verified Campus Affiliate
                        </span>
                      ) : (
                        <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-400/30 rounded-full text-xs font-semibold">
                          Personal Email Mode
                        </span>
                      )}
                    </div>
                    {myInstitution?.hasInstitution ? (
                      <>
                        <h2 className="text-2xl md:text-3xl font-extrabold text-white">
                          {myInstitution.institution.name}
                        </h2>
                        <p className="text-slate-300 text-sm mt-1">
                          Official domain: <span className="font-mono text-indigo-300">@{myInstitution.institution.allowed_email_domain?.replace('@', '')}</span> | {myInstitution.institution.city}, {myInstitution.institution.state}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          <span className="px-2.5 py-1 bg-slate-800/80 rounded-lg text-slate-300 border border-slate-700">
                            Total Desks: {myInstitution.institution.total_seats || 250}
                          </span>
                          <span className="px-2.5 py-1 bg-slate-800/80 rounded-lg text-slate-300 border border-slate-700">
                            Daily Limit: {myInstitution.institution.max_daily_minutes_per_student || 360} mins
                          </span>
                          {myInstitution.institution.exam_priority_enabled && (
                            <span className="px-2.5 py-1 bg-emerald-950/80 text-emerald-300 rounded-lg border border-emerald-700/60 font-semibold">
                              ⚡ Exam-Priority Queue Active
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <h2 className="text-xl md:text-2xl font-bold text-white">
                          No Primary Institution Linked
                        </h2>
                        <p className="text-slate-300 text-sm mt-1 max-w-xl">
                          Your account was created with a personal email (<span className="font-mono text-amber-300">{myInstitution?.userEmail || userEmail}</span>). To link directly to your campus institute, register with your official institutional email (e.g. <span className="font-mono">@institute.ac.in</span>).
                        </p>
                      </>
                    )}
                  </div>

                  {myInstitution?.hasInstitution && (
                    <button
                      onClick={() => navigate(`/library/${myInstitution.institution.id}`)}
                      className="px-6 py-3 bg-[#ffdb4d] hover:bg-[#f0cb3c] text-black font-extrabold rounded-2xl shadow-lg transition-transform hover:scale-105 cursor-pointer whitespace-nowrap self-start md:self-center"
                    >
                      Book Campus Desk ➜
                    </button>
                  )}
                </div>
              </div>

              {/* SECTION 2: MY LIBRARIES (Visited / Booked Libraries for both Case 1 & Case 2) */}
              <div className="flex items-center justify-between pt-2">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">My Libraries</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">All partner libraries and study centers you have booked or have an active profile with.</p>
                </div>
              </div>
              
              {loading ? (
                <div className="py-20 flex justify-center"><div className="w-8 h-8 border-4 border-gray-200 border-t-gray-900 rounded-full animate-spin"></div></div>
              ) : myLibraries.length === 0 ? (
                <div className="bg-white dark:bg-slate-800 rounded-3xl p-10 text-center border border-gray-100 dark:border-slate-700 shadow-sm">
                  <div className="text-5xl mb-4">🏫</div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">No Visited Libraries Yet</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 max-w-sm mx-auto">Libraries where you book seats or passes will appear here for fast re-booking.</p>
                  <button onClick={() => navigate('/search')} className="bg-[#ffdb4d] hover:bg-[#e6c545] text-black font-semibold rounded-xl px-8 py-3 transition shadow-sm cursor-pointer">
                    Search Libraries
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {myLibraries.map((lib: any) => (
                    <div key={lib.library_id} className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-gray-900 mb-1">{lib.library_name}</h3>
                          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="w-2 h-2 rounded-full bg-[#ffdb4d]"></span>
                            {lib.library_category || 'Public Library'}
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-gray-50 rounded-xl p-3 mb-4 text-sm font-medium text-gray-600 flex justify-between items-center">
                        <span>Associated Profile Status</span>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${lib.has_profile || lib.is_claimed ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-700'}`}>
                          {lib.has_profile || lib.is_claimed ? '✓ Verified / Booked' : 'Pending'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <button 
                          onClick={() => navigate(`/library/${lib.library_id}`)}
                          className="py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition text-center"
                        >
                          View Details
                        </button>
                        <button 
                          onClick={() => navigate(`/library/${lib.library_id}/book`)}
                          className="py-2.5 rounded-xl bg-[#ffdb4d] text-black text-sm font-bold hover:bg-[#e6c545] transition text-center"
                        >
                          Book Desk
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PAYMENTS TAB */}
          {activeTab === 'wallet' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-start justify-between mb-8 gap-4 border-b border-gray-200 dark:border-white/10 pb-8 relative overflow-hidden">
                <div className="relative z-10">
                  <h1 className="text-4xl font-black text-gray-900 dark:text-white mb-2 tracking-tight">Payments</h1>
                  <p className="text-gray-500 dark:text-gray-400 text-sm">View your past transactions and dues.</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 mb-6 max-w-4xl">
                 <div className="flex-1 relative w-full">
                    <svg className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    <input type="text" placeholder="Search by library, booking code..." className="w-full bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] text-gray-900 dark:text-white rounded-xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:border-[#ffdb4d] transition shadow-sm" />
                 </div>
                 <button className="w-full sm:w-auto bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] text-gray-700 dark:text-gray-300 px-6 py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-gray-50 dark:hover:bg-[#222] transition shadow-sm font-bold text-sm">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
                    Filter
                 </button>
              </div>

              <div className="bg-white dark:bg-transparent border border-gray-200 dark:border-[#333] rounded-2xl overflow-x-auto max-w-4xl shadow-sm">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-[#333] text-[10px] uppercase tracking-wider text-gray-400 font-bold bg-gray-50 dark:bg-black/20">
                      <th className="p-5">Date</th>
                      <th className="p-5">Description</th>
                      <th className="p-5">Library</th>
                      <th className="p-5">Amount</th>
                      <th className="p-5">Status</th>
                      <th className="p-5 text-center">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#222]">
                    {mockPayments.map((pay: any) => (
                      <tr key={pay.id} className="hover:bg-gray-50 dark:hover:bg-[#111] transition group">
                        <td className="p-5 text-sm text-gray-600 dark:text-gray-400 font-medium">{pay.date}</td>
                        <td className="p-5 text-sm font-bold text-gray-900 dark:text-white">{pay.desc}</td>
                        <td className="p-5 text-sm text-gray-600 dark:text-gray-400 font-medium">{pay.library}</td>
                        <td className="p-5 text-sm font-bold text-gray-900 dark:text-white">{pay.amount}</td>
                        <td className="p-5 text-sm">
                           <span className={`flex items-center gap-1.5 font-bold text-[11px] uppercase tracking-wider ${pay.status === 'Paid' ? 'text-emerald-500' : 'text-rose-500'}`}>
                             <span className={`w-1.5 h-1.5 rounded-full ${pay.status === 'Paid' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                             {pay.status}
                           </span>
                        </td>
                        <td className="p-5 text-center">
                           <button className="text-gray-400 hover:text-[#d4af37] transition p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#222]">
                              <svg className="w-5 h-5 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                           </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-center max-w-4xl mt-6">
                <div className="flex items-center gap-2">
                   <button className="w-8 h-8 rounded-lg border border-gray-200 dark:border-[#333] flex items-center justify-center text-gray-400 hover:bg-gray-50 dark:hover:bg-[#222] transition">
                     <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                   </button>
                   <button className="w-8 h-8 rounded-lg bg-[#ffdb4d] text-black font-bold text-xs flex items-center justify-center shadow-sm">1</button>
                   <button className="w-8 h-8 rounded-lg border border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-400 font-bold text-xs flex items-center justify-center hover:bg-gray-50 dark:hover:bg-[#222] transition">2</button>
                   <button className="w-8 h-8 rounded-lg border border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-400 font-bold text-xs flex items-center justify-center hover:bg-gray-50 dark:hover:bg-[#222] transition">3</button>
                   <span className="text-gray-400 font-bold px-1">...</span>
                   <button className="w-8 h-8 rounded-lg border border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-400 font-bold text-xs flex items-center justify-center hover:bg-gray-50 dark:hover:bg-[#222] transition">8</button>
                   <button className="w-8 h-8 rounded-lg border border-gray-200 dark:border-[#333] flex items-center justify-center text-gray-400 hover:bg-gray-50 dark:hover:bg-[#222] transition">
                     <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                   </button>
                </div>
              </div>
            </div>
          )}

          {/* COMPLAINTS TAB */}
          {activeTab === 'complaints' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4 border-b border-gray-200 dark:border-white/10 pb-8 relative overflow-hidden">
                <div className="relative z-10">
                  <h1 className="text-4xl font-black text-gray-900 dark:text-white mb-2 tracking-tight">Support Requests</h1>
                  <p className="text-gray-500 dark:text-gray-400 text-sm">Raise and track your requests and issues with libraries.</p>
                </div>
                <div className="relative z-10">
                  <button onClick={() => setShowComplaintModal(true)} className="bg-[#ffdb4d] text-black px-6 py-3 rounded-xl text-sm font-bold shadow-sm hover:bg-[#e6c545] transition flex items-center gap-2">
                     <span className="text-lg font-black leading-none">+</span> Raise a Request
                  </button>
                </div>
              </div>

              <div className="space-y-4 max-w-4xl">
                 {myComplaints.length === 0 ? (
                    <div className="text-center py-10 text-gray-500 dark:text-gray-400">
                      No support requests found.
                    </div>
                 ) : (
                   myComplaints.map(comp => (
                      <div key={comp.id} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-5 flex items-start gap-5 hover:border-gray-300 dark:hover:border-[#555] transition cursor-pointer group shadow-sm hover:shadow-md">
                         <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                               <span className={`px-2.5 py-1 rounded-md uppercase text-[9px] font-black tracking-wider text-white dark:text-black ${
                                 comp.status === 'PENDING' ? 'bg-amber-500' :
                                 comp.status === 'UNDER_REVIEW' ? 'bg-blue-500' :
                                 comp.status === 'RESOLVED' ? 'bg-emerald-500' : 'bg-gray-500'
                               }`}>
                                 {comp.status.replace('_', ' ')}
                               </span>
                               <span className={`px-2.5 py-1 rounded-md uppercase text-[9px] font-black tracking-wider text-white dark:text-black ${
                                 comp.priority === 'URGENT' ? 'bg-rose-500' :
                                 comp.priority === 'HIGH' ? 'bg-amber-500' : 'bg-slate-500'
                               }`}>
                                 {comp.priority}
                               </span>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1.5 group-hover:text-[#d4af37] transition">{comp.category}</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{comp.description}</p>
                            
                            {comp.owner_resolution_notes && (
                              <div className="bg-gray-50 dark:bg-[#1a1a1a] p-3 rounded-xl mb-4 border border-gray-100 dark:border-[#222]">
                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Reply from Library:</p>
                                <p className="text-xs text-gray-600 dark:text-gray-400">{comp.owner_resolution_notes}</p>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-gray-500 dark:text-gray-500">
                               <span className="flex items-center gap-1.5"><span className="opacity-70">🏢</span> {comp.library_name || 'System'}</span>
                               <span className="flex items-center gap-1.5"><span className="opacity-70">⏱️</span> {new Date(comp.created_at).toLocaleDateString()}</span>
                               <span className="flex items-center gap-1.5"><span className="opacity-70">🏷️</span> ID: {comp.ticket_code}</span>
                            </div>
                         </div>
                      </div>
                   ))
                 )}
              </div>

              {/* COMPLAINT CREATE MODAL */}
              {showComplaintModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-white dark:bg-[#0a0a0a] rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-200 dark:border-[#333]">
                    <div className="flex justify-between items-center mb-6">
                      <h3 className="text-xl font-bold text-gray-900 dark:text-white">Raise Support Request</h3>
                      <button onClick={() => setShowComplaintModal(false)} className="text-gray-400 hover:text-gray-900 dark:hover:text-white transition">✕</button>
                    </div>
                    
                    <form onSubmit={handleCreateComplaint} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Library *</label>
                        <select 
                          required
                          value={complaintForm.libraryId}
                          onChange={e => setComplaintForm({...complaintForm, libraryId: e.target.value})}
                          className="w-full bg-gray-50 dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-3 text-sm text-gray-900 dark:text-white"
                        >
                          <option value="">Select a library...</option>
                          {/* Map unique libraries from bookings */}
                          {Array.from(new Map(bookings.map(b => [b.library_id || b.library_name, b])).values()).map((b: any) => (
                            <option key={b.library_id || b.id} value={b.library_id || b.id}>
                              {b.library_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Category *</label>
                          <select 
                            value={complaintForm.category}
                            onChange={e => setComplaintForm({...complaintForm, category: e.target.value})}
                            className="w-full bg-gray-50 dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-3 text-sm text-gray-900 dark:text-white"
                          >
                            <option value="FACILITY">Facility / Maintenance</option>
                            <option value="STAFF">Staff Behavior</option>
                            <option value="NOISE">Noise Level</option>
                            <option value="WIFI">Internet / WiFi</option>
                            <option value="OTHER">Other Request</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Priority</label>
                          <select 
                            value={complaintForm.priority}
                            onChange={e => setComplaintForm({...complaintForm, priority: e.target.value})}
                            className="w-full bg-gray-50 dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-3 text-sm text-gray-900 dark:text-white"
                          >
                            <option value="NORMAL">Normal</option>
                            <option value="HIGH">High</option>
                            <option value="URGENT">Urgent</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">Describe your issue / request *</label>
                        <textarea 
                          required
                          rows={4}
                          value={complaintForm.description}
                          onChange={e => setComplaintForm({...complaintForm, description: e.target.value})}
                          placeholder="Please provide details so the library admin can help you..."
                          className="w-full bg-gray-50 dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-xl px-4 py-3 text-sm text-gray-900 dark:text-white resize-none"
                        ></textarea>
                      </div>

                      <div className="pt-2 flex gap-3">
                        <button type="button" onClick={() => setShowComplaintModal(false)} className="flex-1 py-3 rounded-xl border border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-300 font-bold text-sm">
                          Cancel
                        </button>
                        <button type="submit" disabled={complaintSubmitting} className="flex-1 py-3 rounded-xl bg-[#ffdb4d] text-black font-bold shadow-sm hover:bg-[#e6c545] transition disabled:opacity-50">
                          {complaintSubmitting ? 'Submitting...' : 'Submit Request'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BOOKS TAB */}
          {activeTab === 'books' && (
            <div className="space-y-8 animate-fade-in">
              <div className="border-b border-gray-200 dark:border-white/10 pb-6">
                <h1 className="text-4xl font-black text-gray-900 dark:text-white mb-2 tracking-tight">My Books</h1>
                <p className="text-gray-500 dark:text-gray-400 text-sm">Track your issued books and reading history.</p>
              </div>

              <div className="flex overflow-x-auto hide-scrollbar gap-3 pb-2">
                {['Currently Issued (2)', 'Reading History', 'Reserved (1)', 'Fines (0)'].map((tab) => (
                  <button key={tab} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center border whitespace-nowrap ${tab === 'Currently Issued (2)' ? 'bg-[#ffdb4d] text-black border-[#ffdb4d] shadow-sm' : 'bg-white dark:bg-transparent text-gray-600 dark:text-gray-400 border-gray-200 dark:border-[#333] hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5'}`}>
                    {tab}
                  </button>
                ))}
              </div>

              <div>
                 <div className="flex items-center justify-between mb-5 max-w-4xl">
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white">My Loans</h2>
                    <button className="text-[#d4af37] font-bold text-sm flex items-center gap-1 hover:underline transition">View All <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg></button>
                 </div>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl">
                    {mockBooksLoan.map(loan => (
                      <div key={loan.id} className="bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-3xl p-6 flex flex-col sm:flex-row gap-6 items-start shadow-sm hover:shadow-md transition">
                         <div className="w-28 shrink-0 rounded-xl overflow-hidden shadow-md border border-gray-200 dark:border-[#222]">
                            <img src={loan.img} alt={loan.title} className="w-full h-auto object-cover" />
                         </div>
                         <div className="flex-1 w-full">
                            <div className="flex justify-between items-start mb-3">
                               <div>
                                 <h3 className="text-xl font-bold text-gray-900 dark:text-white leading-tight mb-1">{loan.title}</h3>
                                 <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2.5">{loan.author}</p>
                                 <p className="text-xs text-gray-400 flex items-center gap-1.5 font-medium">📍 {loan.lib}</p>
                               </div>
                               <span className="border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 shadow-sm">
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg> On loan
                               </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 mt-5 pt-5 border-t border-gray-100 dark:border-[#222]">
                               <div>
                                  <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1.5">Borrowed</p>
                                  <p className="text-sm font-bold text-gray-900 dark:text-white">{loan.borrowed}</p>
                               </div>
                               <div>
                                  <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1.5">Due back</p>
                                  <p className="text-sm font-bold text-gray-900 dark:text-white">{loan.due}</p>
                               </div>
                               <div className="text-right">
                                  <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1.5">Days left</p>
                                  <p className="text-sm font-black text-[#d4af37]">{loan.daysLeft} days</p>
                               </div>
                            </div>
                         </div>
                      </div>
                    ))}
                 </div>
              </div>

              <div className="mt-14 max-w-4xl">
                 <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Books at your libraries</h2>
                 <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Filter by library to view real registered books and availability.</p>
                 {(() => {
                   const bookLibCandidates: { id: string; name: string }[] = [];
                   const seenIds = new Set<string>();
                   for (const l of (myLibraries.length > 0 ? myLibraries : allLibraries)) {
                     const lid = l.library_id || l.id;
                     if (lid && !seenIds.has(lid)) {
                       seenIds.add(lid);
                       bookLibCandidates.push({ id: lid, name: l.library_name || l.name || 'Library' });
                     }
                   }
                   for (const b of bookings) {
                     if (b.library_id && !seenIds.has(b.library_id)) {
                       seenIds.add(b.library_id);
                       bookLibCandidates.push({ id: b.library_id, name: b.library_name || 'Library' });
                     }
                   }
                   const activeLibId = selectedBooksLibraryId || (bookLibCandidates[0]?.id ?? '');
                   const loadBooksForLib = async (libId: string) => {
                     setSelectedBooksLibraryId(libId);
                     if (!libId) { setLibraryBooks([]); return; }
                     setLibraryBooksLoading(true);
                     try {
                       const { data } = await api.get(`/api/v1/libraries/${libId}/books`);
                       setLibraryBooks(Array.isArray(data?.data) ? data.data : []);
                     } catch {
                       setLibraryBooks([]);
                     } finally {
                       setLibraryBooksLoading(false);
                     }
                   };
                   const filteredBooks = libraryBooks.filter((book: any) => {
                     const q = bookSearchQuery.trim().toLowerCase();
                     const title = (book.title || '').toLowerCase();
                     const author = (book.author || '').toLowerCase();
                     const cat = (book.category || '').toUpperCase();
                     const matchesQuery = !q || title.includes(q) || author.includes(q);
                     const matchesCat = bookCategoryFilter === 'ALL' || cat === bookCategoryFilter.toUpperCase();
                     return matchesQuery && matchesCat;
                   });
                   const uniqueCats = Array.from(new Set(libraryBooks.map((b: any) => b.category).filter(Boolean)));
                   return (
                     <>
                       <div className="flex flex-col sm:flex-row items-center gap-4 mb-6">
                         <div className="relative w-full sm:w-64">
                           <select
                             value={activeLibId}
                             onChange={(e) => loadBooksForLib(e.target.value)}
                             className="w-full bg-white dark:bg-[#111] border border-[#ffdb4d] text-gray-900 dark:text-white rounded-xl px-4 py-3.5 text-sm font-bold focus:outline-none shadow-sm"
                           >
                             {bookLibCandidates.length === 0 ? (
                               <option value="">No registered libraries</option>
                             ) : (
                               bookLibCandidates.map((lib) => (
                                 <option key={lib.id} value={lib.id}>{lib.name}</option>
                               ))
                             )}
                           </select>
                         </div>
                         <div className="flex-1 relative w-full">
                           <svg className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-[#d4af37]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                           <input
                             type="text"
                             value={bookSearchQuery}
                             onChange={(e) => setBookSearchQuery(e.target.value)}
                             placeholder="Search books by title or author..."
                             className="w-full bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] text-gray-900 dark:text-white rounded-xl pl-12 pr-4 py-3.5 text-sm font-medium focus:outline-none focus:border-[#ffdb4d] transition shadow-sm"
                           />
                         </div>
                         <div className="relative w-full sm:w-auto min-w-[180px]">
                           <select
                             value={bookCategoryFilter}
                             onChange={(e) => setBookCategoryFilter(e.target.value)}
                             className="w-full bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] text-gray-900 dark:text-white rounded-xl px-4 py-3.5 text-sm font-bold focus:outline-none focus:border-[#ffdb4d] shadow-sm transition"
                           >
                             <option value="ALL">All categories</option>
                             {uniqueCats.map((cat: any) => (
                               <option key={cat} value={cat}>{cat}</option>
                             ))}
                           </select>
                         </div>
                       </div>

                       {bookLibCandidates.length > 0 && (
                         <div className="flex items-center gap-3 mb-6 overflow-x-auto hide-scrollbar pb-2">
                           {bookLibCandidates.map((lib) => (
                             <button
                               key={lib.id}
                               type="button"
                               onClick={() => loadBooksForLib(lib.id)}
                               className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap border transition cursor-pointer ${
                                 activeLibId === lib.id
                                   ? 'bg-[#ffdb4d] text-black border-[#ffdb4d] shadow-sm'
                                   : 'bg-white dark:bg-[#111] border-gray-200 dark:border-[#333] text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                               }`}
                             >
                               {lib.name}
                             </button>
                           ))}
                           {activeLibId && libraryBooks.length === 0 && !libraryBooksLoading && (
                             <button
                               type="button"
                               onClick={() => loadBooksForLib(activeLibId)}
                               className="px-4 py-2.5 rounded-xl text-xs font-bold border border-gray-300 dark:border-[#333] text-gray-600 dark:text-gray-300 hover:border-[#ffdb4d] cursor-pointer"
                             >
                               ↻ Load Books
                             </button>
                           )}
                         </div>
                       )}

                       <div className="bg-white dark:bg-transparent border border-gray-200 dark:border-[#333] rounded-3xl overflow-hidden shadow-sm">
                         {libraryBooksLoading ? (
                           <div className="p-12 text-center text-sm font-bold text-gray-500">Loading books for this library…</div>
                         ) : filteredBooks.length === 0 ? (
                           <div className="p-12 text-center space-y-2">
                             <div className="text-4xl">📚</div>
                             <p className="text-base font-bold text-gray-900 dark:text-white">No books available for this library</p>
                             <p className="text-xs text-gray-500 dark:text-gray-400">
                               This library has not registered any books in the catalog yet. Select another library above or ask at the circulation desk.
                             </p>
                           </div>
                         ) : (
                           <table className="w-full text-left border-collapse">
                             <thead>
                               <tr className="border-b border-gray-200 dark:border-[#333] text-[10px] uppercase tracking-wider text-gray-400 font-bold bg-gray-50 dark:bg-black/20">
                                 <th className="p-5">Title</th>
                                 <th className="p-5">Category</th>
                                 <th className="p-5 text-center">Available Copies</th>
                                 <th className="p-5 text-center">Code</th>
                               </tr>
                             </thead>
                             <tbody className="divide-y divide-gray-100 dark:divide-[#222]">
                               {filteredBooks.map((book: any) => (
                                 <tr key={book.id} className="hover:bg-gray-50 dark:hover:bg-[#111] transition group">
                                   <td className="p-5">
                                     <p className="text-sm font-bold text-gray-900 dark:text-white mb-1">{book.title}</p>
                                     <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{book.author || 'Unknown Author'}</p>
                                   </td>
                                   <td className="p-5 text-xs font-bold text-gray-600 dark:text-gray-400">{book.category || 'General'}</td>
                                   <td className="p-5 text-center text-sm font-black text-gray-900 dark:text-white">
                                     {book.available_copies ?? book.availableCopies ?? book.total_copies ?? 0}
                                   </td>
                                   <td className="p-5 text-center font-mono text-xs text-gray-500">{book.book_code || book.bookCode || '—'}</td>
                                 </tr>
                               ))}
                             </tbody>
                           </table>
                         )}
                       </div>
                     </>
                   );
                 })()}

                 <p className="text-xs text-gray-400 mt-6 font-medium text-center sm:text-left">Ask at the library's desk to borrow a book.</p>
              </div>

              {/* Bottom Card for Explore */}
              <div className="mt-10 bg-[#111] border border-[#333] rounded-3xl p-6 sm:p-10 max-w-4xl flex flex-col sm:flex-row items-center justify-between gap-8 overflow-hidden relative shadow-sm">
                 <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#ffdb4d]/10 pointer-events-none"></div>
                 <div className="flex items-center gap-8 relative z-10">
                    <div className="w-24 shrink-0 opacity-80 group-hover:opacity-100 transition drop-shadow-2xl">
                       <div className="text-7xl">📚</div>
                    </div>
                    <div className="text-center sm:text-left">
                       <h3 className="text-2xl font-bold text-white mb-2">Explore More Books</h3>
                       <p className="text-sm text-gray-400 max-w-xs leading-relaxed">Search and reserve books from your preferred libraries.</p>
                    </div>
                 </div>
                 <button onClick={() => navigate('/search')} className="w-full sm:w-auto bg-[#ffdb4d] text-black px-8 py-4 rounded-xl font-black text-sm hover:bg-[#e6c545] transition flex justify-center items-center gap-2 shadow-sm relative z-10">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    Find Books
                 </button>
              </div>
            </div>
          )}

        </div>
      </div>


        {/* Module 39: Single Immutable Booking Timeline Modal */}
        {selectedTimelineId && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 relative">
              <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                    📜 Single Immutable Event Log
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">Server Audit Trail · Module 39</p>
                </div>
                <button
                  onClick={() => setSelectedTimelineId(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {loadingTimeline ? (
                <div className="py-12 text-center text-xs text-slate-400">Loading server timeline events…</div>
              ) : timelineEvents.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No event audit trail recorded for this booking.</div>
              ) : (
                <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                  {timelineEvents.map((evt, idx) => (
                    <div key={idx} className="flex items-start gap-3 relative">
                      <div className="w-3 h-3 rounded-full bg-violet-600 mt-1 flex-shrink-0" />
                      {idx < timelineEvents.length - 1 && (
                        <div className="absolute left-[5px] top-4 w-0.5 h-full bg-slate-200 dark:bg-slate-800 -z-0" />
                      )}
                      <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 flex-1 space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-200">{evt.action}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {new Date(evt.event_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xxs text-slate-500 font-mono">{evt.source} · Actor: {evt.actor_role}</p>
                        {evt.detail && (
                          <div className="text-xxs font-mono bg-white dark:bg-slate-900 p-1.5 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 overflow-x-auto">
                            {evt.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {/* Session Extension / Top-Up Modal (Student Gap Closure #4 & #5) */}
        {topupBooking && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 relative">
              <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-base flex items-center gap-2">
                    ⚡ Extend Session (Top-Up)
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    {topupBooking.library_name} · Current Seat: {topupBooking.seat_code}
                  </p>
                </div>
                <button
                  onClick={() => setTopupBooking(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center font-bold text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-xs text-violet-700 dark:text-violet-300">
                <span>⏱️ Current Session End: <strong>{new Date(topupBooking.valid_until).toLocaleTimeString()}</strong></span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Available extend ceiling: <strong>{extendOptions?.maxExtendMinutes ?? 240} min</strong> (max 240m / 6h total cap)
                  {extendOptions?.nextBookingStartsAt && (
                    <span className="block text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                      Next booking starts at {new Date(extendOptions.nextBookingStartsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </p>
              </div>

              {/* Extension Duration Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Select Additional Duration (Auto up to {extendOptions?.maxExtendMinutes ?? 240} min · Owner Approval above cap):
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[30, 60, 120, 180, 240].map((mins) => {
                    const maxAllowed = extendOptions?.maxExtendMinutes ?? 240;
                    const needsApproval = maxAllowed <= 0 || mins > maxAllowed;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setTopupMinutes(mins)}
                        className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          topupMinutes === mins
                            ? needsApproval
                              ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-md'
                              : 'border-violet-600 bg-violet-600 text-white shadow-md shadow-violet-500/20'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-violet-400'
                        }`}
                      >
                        +{mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">Custom (min):</span>
                  <input
                    type="number"
                    min={15}
                    max={360}
                    value={topupMinutes}
                    onChange={(e) => {
                      const val = Math.max(15, Math.min(360, Number(e.target.value) || 15));
                      setTopupMinutes(val);
                    }}
                    className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                  />
                </div>
                {((extendOptions?.maxExtendMinutes ?? 240) <= 0 || topupMinutes > (extendOptions?.maxExtendMinutes ?? 240)) && (
                  <p className="mt-2 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl px-3 py-2">
                    📩 Exceeds automatic cap — clicking below will send an approval request to the Library Owner.
                  </p>
                )}
              </div>

              {/* Seat Availability / Alternatives */}
              {topupAlternatives && (
                <div className="space-y-3">
                  {(topupAlternatives.allowed || topupAlternatives.canExtendSameSeat) ? (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                      <span>✓ Current seat ({topupBooking.seat_code}) is available for continuous study!</span>
                    </div>
                  ) : ((topupAlternatives.availableNow && topupAlternatives.availableNow.length > 0) || (topupAlternatives.alternatives && topupAlternatives.alternatives.length > 0)) ? (
                    <div className="space-y-2">
                      <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                        ⚠️ Current seat is booked after your slot. Choose an available alternative desk:
                      </p>
                      <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto">
                        {(topupAlternatives.availableNow || topupAlternatives.alternatives || []).map((alt: any) => (
                          <button
                            key={alt.id || alt.seat_id}
                            type="button"
                            onClick={() => setSelectedAltSeatId(alt.id || alt.seat_id)}
                            className={`p-2 text-xs font-mono font-bold rounded-lg border transition ${
                              selectedAltSeatId === (alt.id || alt.seat_id)
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                            }`}
                          >
                            {alt.seatCode || alt.seat_code}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : topupAlternatives.message ? (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
                      {topupAlternatives.message}
                    </div>
                  ) : null}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTopupBooking(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={topupLoading}
                  onClick={handleConfirmTopup}
                  className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md shadow-violet-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {topupLoading
                    ? 'Submitting…'
                    : ((extendOptions?.maxExtendMinutes ?? 240) <= 0 || topupMinutes > (extendOptions?.maxExtendMinutes ?? 240))
                    ? `📩 Request Owner Approval (+${topupMinutes}m)`
                    : `Confirm +${topupMinutes}m Extension`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL: TEMPORARY OUT WITH REASON ── */}
        {showTempOutModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-amber-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-fade-in">
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500 text-black">
                    🚶 Temporary Out
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-headers mt-1">
                    Step Out from Your Desk
                  </h3>
                </div>
                <button
                  onClick={() => setShowTempOutModal(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your seat remains reserved while you step out. Maximum absence allowed is <strong>45 minutes</strong>.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Select Reason:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'LUNCH_BREAK', label: '🍱 Lunch / Meal' },
                    { key: 'TEA_BREAK', label: '☕ Tea / Coffee' },
                    { key: 'WASHROOM', label: '🚻 Restroom' },
                    { key: 'PHONE_CALL', label: '📞 Urgent Call' },
                    { key: 'DISCUSSION', label: '🗣️ Discussion' },
                    { key: 'OTHER', label: '🎒 Brief Errand' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTempOutReason(item.key)}
                      className={`p-2.5 rounded-xl border text-xs font-bold text-left transition cursor-pointer flex items-center gap-2 ${
                        tempOutReason === item.key
                          ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-2 ring-amber-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Optional Note:
                </label>
                <input
                  type="text"
                  value={tempOutNotes}
                  onChange={(e) => setTempOutNotes(e.target.value)}
                  placeholder="e.g. Back in 20 minutes"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTempOutModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={tempOutSubmitting}
                  onClick={() => {
                    const activeB = actionBooking || nowBookings[0] || upcomingBookings[0] || bookings[0];
                    if (activeB) handleTemporaryOut(activeB.id);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold shadow-md shadow-amber-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {tempOutSubmitting ? 'Logging...' : 'Confirm Step Out'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL: REDUCE TIME ── */}
        {showReduceTimeModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-sky-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-fade-in">
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-sky-500 text-white">
                    ⏳ Wants to Reduce Time
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-headers mt-1">
                    Shorten Booking Duration
                  </h3>
                </div>
                <button
                  onClick={() => setShowReduceTimeModal(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Leaving early? Reduce your booking duration to immediately release your seat for students waiting in queue!
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-2">
                  Select Reduction Amount:
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[30, 60, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setReduceMinutes(mins)}
                      className={`py-3 px-2 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                        reduceMinutes === mins
                          ? 'border-sky-500 bg-sky-500 text-white shadow-md shadow-sky-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-400'
                      }`}
                    >
                      -{mins >= 60 ? `${mins / 60} Hour` : `${mins} Mins`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-700 dark:text-sky-300">
                💡 Fair Allocation: By freeing your remaining time early, the FIFO seat queue will automatically notify the next student in line.
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReduceTimeModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reduceSubmitting}
                  onClick={() => {
                    const activeB = actionBooking || nowBookings[0] || upcomingBookings[0] || bookings[0];
                    if (activeB) handleReduceTime(activeB.id);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
                >
                  {reduceSubmitting ? 'Reducing...' : `Confirm -${reduceMinutes}m Reduction`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL: REQUEST VISITOR PASS FROM DASHBOARD ── */}
        {showDashboardVisitorModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-violet-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-violet-600 text-white">
                    🎟️ Request Visitor Pass
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-headers mt-1">
                    40-Minute Circulation Visit
                  </h3>
                </div>
                <button
                  onClick={() => setShowDashboardVisitorModal(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleDashboardVisitorSubmit} className="space-y-4 text-xs">
                <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-violet-800 dark:text-violet-300 text-[11px] leading-relaxed">
                  Enter library counter for book issue/return, enquiry, or document collection without reserving a full desk.
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Select Target Library *
                  </label>
                  {allLibraries.length > 0 ? (
                    <select
                      required
                      value={dashVisitorLibId}
                      onChange={e => setDashVisitorLibId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold text-xs"
                    >
                      <option value="">-- Choose Any Library --</option>
                      {allLibraries.filter((l: any) => l.allowVisitorPasses !== false && l.allow_visitor_passes !== false).map(l => (
                        <option key={l.id} value={l.id}>{l.name} ({l.city || l.locality || 'Campus'})</option>
                      ))}
                    </select>
                  ) : myLibraries.length > 0 ? (
                    <select
                      required
                      value={dashVisitorLibId}
                      onChange={e => setDashVisitorLibId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold text-xs"
                    >
                      <option value="">-- Choose Library --</option>
                      {myLibraries.filter((l: any) => l.allowVisitorPasses !== false && l.allow_visitor_passes !== false).map(l => (
                        <option key={l.library_id} value={l.library_id}>{l.library_name} ({l.city})</option>
                      ))}
                    </select>
                  ) : bookings.length > 0 ? (
                    <select
                      required
                      value={dashVisitorLibId}
                      onChange={e => setDashVisitorLibId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white font-bold text-xs"
                    >
                      <option value="">-- Choose Library --</option>
                      {Array.from(new Map(bookings.map(b => [b.library_id || b.library_name, b])).values()).filter((b: any) => b.allowVisitorPasses !== false && b.allow_visitor_passes !== false).map((b: any) => (
                        <option key={b.id} value={b.library_id || b.id}>{b.library_name} ({b.city || 'Campus'})</option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-500">
                      Loading available libraries...
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Visit Purpose *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'CIRCULATION', label: '📖 Book Loan / Return' },
                      { id: 'ENQUIRY_INSPECTION', label: '🔍 Facility Enquiry' },
                      { id: 'DOCUMENT_SUBMISSION', label: '📄 Document Drop' },
                      { id: 'GENERAL_VISIT', label: '👥 General Visit' },
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setDashVisitorPurpose(p.id)}
                        className={`p-2.5 rounded-xl border text-left font-bold transition text-xs ${
                          dashVisitorPurpose === p.id
                            ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDashboardVisitorModal(false)}
                    className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={dashVisitorLoading}
                    className="flex-1 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-extrabold shadow-md transition disabled:opacity-50 cursor-pointer"
                  >
                    {dashVisitorLoading ? 'Submitting...' : 'Submit Request →'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-[#111] border-t border-gray-200 dark:border-[#222] shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.1)] z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="flex justify-around items-center px-2 py-2">
           <button onClick={() => setActiveTab('active' as any)} className={`flex flex-col items-center gap-1 p-2 transition w-16 ${activeTab === 'active' ? 'text-[#d4af37]' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" /></svg>
              <span className="text-[10px] font-bold">Home</span>
           </button>
           <button onClick={() => navigate('/search')} className="flex flex-col items-center gap-1 p-2 transition w-16 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <span className="text-[10px] font-bold">Search</span>
           </button>
           <button onClick={() => setActiveTab('bookings')} className={`flex flex-col items-center gap-1 p-2 transition w-16 ${activeTab === 'bookings' ? 'text-[#d4af37]' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>
              <span className="text-[10px] font-bold">Bookings</span>
           </button>
           <button onClick={() => setActiveTab('waitlists' as any)} className={`flex flex-col items-center gap-1 p-2 transition w-16 ${activeTab === 'waitlists' ? 'text-[#d4af37]' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span className="text-[10px] font-bold">Waitlists</span>
           </button>
        </div>
      </div>
    </div>
  );
}

interface BookingRowProps {
  booking: StudentBooking;
  onCancel?: (id: string) => void;
  onDispute?: (id: string) => void;
  onVacateSelf?: (id: string) => void;
  onViewTimeline?: (id: string) => void;
  onTopup?: (booking: StudentBooking) => void;
  onRebookCheck?: (booking: StudentBooking) => void;
  rebookInfo?: any;
  checkingRebookId?: string | null;
  cancellingId?: string | null;
  disputingId?: string | null;
  vacatingSelfId?: string | null;
  isPast?: boolean;
  isCancelled?: boolean;
}

function BookingRow({
  booking,
  onCancel,
  onDispute,
  onVacateSelf,
  onViewTimeline,
  onTopup,
  onRebookCheck,
  rebookInfo,
  checkingRebookId,
  cancellingId,
  disputingId,
  vacatingSelfId,
  isPast,
  isCancelled
}: BookingRowProps) {
  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-base">
              {booking.library_name}
            </h4>
            <span className="px-2 py-0.5 rounded-full text-xxs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {booking.pass_type}
            </span>
            {booking.dispute_resolution_status && (
              <span className="px-2 py-0.5 rounded-full text-xxs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/20">
                Dispute: {booking.dispute_resolution_status}
              </span>
            )}
          </div>

          <p className="text-xs text-slate-500">
            Seat {booking.seat_code} {booking.locker_code ? `· Locker ${booking.locker_code}` : ''} · Ref: <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{booking.booking_reference}</span>
          </p>

          {/* Dual Duration Display for Past Sessions */}
          {isPast ? (
            <div className="space-y-0.5 pt-1">
              <p className="text-xs text-slate-500 font-mono">
                📅 <strong>Booked:</strong> {new Date(booking.valid_from).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(booking.valid_until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({new Date(booking.valid_from).toLocaleDateString()})
              </p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono font-semibold">
                ⏱️ <strong>Actual Usage:</strong> {booking.checked_in_at ? `${new Date(booking.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${booking.completed_at ? new Date(booking.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Vacated'} (${booking.actual_hours ? Math.round(booking.actual_hours * 10) / 10 : 3.0}h actual)` : '3.0h session completed'}
              </p>
            </div>
          ) : (
            <div className="space-y-0.5 pt-0.5">
              <p className="text-xs text-amber-500 dark:text-amber-400 font-mono font-bold">
                ⏰ <strong>Slot:</strong> {new Date(booking.valid_from).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(booking.valid_until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({new Date(booking.valid_from).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })})
              </p>
              {!(booking.status === 'IN_USE' || Boolean(booking.checked_in_at)) && (
                <span className="inline-block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  📍 Awaiting Check-In (Desk QR / Staff Check-in unlocks actions)
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-end sm:self-auto">
          {isPast && onRebookCheck && (
            <button
              onClick={() => onRebookCheck(booking)}
              disabled={checkingRebookId === booking.id}
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1"
            >
              {checkingRebookId === booking.id ? 'Checking…' : '🔁 Rebook'}
            </button>
          )}

          {onViewTimeline && (
            <button
              onClick={() => onViewTimeline(booking.id)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Timeline
            </button>
          )}

          <Link
            to={`/booking/${booking.id}/confirmed`}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            View Pass
          </Link>

          {!isPast && !isCancelled && (booking.status === 'IN_USE' || Boolean(booking.checked_in_at)) && onTopup && (
            <button
              onClick={() => onTopup(booking)}
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1"
            >
              ⚡ Extend Session
            </button>
          )}

          {!isPast && !isCancelled && onVacateSelf && (booking.status === 'IN_USE' || Boolean(booking.checked_in_at)) && (
            <button
              onClick={() => onVacateSelf(booking.id)}
              disabled={vacatingSelfId === booking.id}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {vacatingSelfId === booking.id ? 'Vacating…' : 'Vacate Now (Self)'}
            </button>
          )}

          {!isPast && !isCancelled && onCancel && (
            <button
              onClick={() => onCancel(booking.id)}
              disabled={cancellingId === booking.id}
              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold transition cursor-pointer"
            >
              {cancellingId === booking.id ? 'Cancelling…' : 'Cancel'}
            </button>
          )}

          {isCancelled && !booking.dispute_resolution_status && onDispute && (
            <button
              onClick={() => onDispute(booking.id)}
              disabled={disputingId === booking.id}
              className="px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-xs font-semibold transition cursor-pointer"
            >
              {disputingId === booking.id ? 'Filing…' : "Dispute (It Wasn't Me)"}
            </button>
          )}
        </div>
      </div>

      {/* Inline Rebook Availability Banner */}
      {rebookInfo && (
        <div className={`p-3 rounded-xl border text-xs flex justify-between items-center ${
          rebookInfo.sameSeatAvailableNow
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
        }`}>
          <div>
            <p className="font-bold">
              {rebookInfo.sameSeatAvailableNow
                ? `✓ Same Seat (${rebookInfo.seatCode}) is Available Now at ${rebookInfo.libraryName}!`
                : `⚠️ Seat ${rebookInfo.seatCode} is currently occupied at ${rebookInfo.libraryName}.`}
            </p>
            <p className="text-[11px] opacity-80 mt-0.5">
              Suggested times: {rebookInfo.suggestedTimes?.join(', ') || 'Next slots available'}
            </p>
          </div>

          <Link
            to={`/search?libraryId=${rebookInfo.libraryId}&seatId=${rebookInfo.seatId}`}
            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs shadow-sm"
          >
            📅 Book Now
          </Link>
        </div>
      )}
    </div>
  );
}
