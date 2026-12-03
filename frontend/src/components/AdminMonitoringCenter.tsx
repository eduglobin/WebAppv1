import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

interface AdminMonitoringCenterProps {
  token: string;
  libraries: Array<{ id: string; name: string; city?: string }>;
}

export default function AdminMonitoringCenter({ token, libraries }: AdminMonitoringCenterProps) {
  const [subTab, setSubTab] = useState<'COMMAND' | 'AUDIT' | 'FAIRNESS' | 'HEALTH'>('COMMAND');
  const [summary, setSummary] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [sysHealth, setSysHealth] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [auditSearch, setAuditSearch] = useState('');
  const [auditAction, setAuditAction] = useState('ALL');
  const [auditLibId, setAuditLibId] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/api/v1/admin/monitoring/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data?.success) setSummary(res.data.data);
    } catch (e) {
      console.error('Failed to fetch monitoring summary:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: '80' };
      if (auditLibId) params.libraryId = auditLibId;
      if (auditAction && auditAction !== 'ALL') params.action = auditAction;
      if (auditSearch.trim()) params.search = auditSearch.trim();
      const res = await axios.get(`${API_BASE}/api/v1/admin/monitoring/audit-logs`, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      if (res.data?.success && Array.isArray(res.data.data)) setAuditLogs(res.data.data);
    } catch (e) {
      console.error('Failed to fetch audit logs:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchSystemHealth = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/api/v1/admin/monitoring/system-health`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data?.success) setSysHealth(res.data.data);
    } catch (e) {
      console.error('Failed to fetch system health:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const res = await axios.get(`${API_BASE}/api/v1/admin/monitoring/export.csv`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `eduglobin-admin-monitoring-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      alert('Failed to export monitoring CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    if (subTab === 'COMMAND' || subTab === 'FAIRNESS') fetchSummary();
    else if (subTab === 'AUDIT') fetchAuditLogs();
    else if (subTab === 'HEALTH') fetchSystemHealth();
  }, [token, subTab]);

  const occ = summary?.liveOccupancy || {};
  const qTel = summary?.queueTelemetry || {};
  const sec = summary?.securitySummary || {};
  const fairnessMetrics = summary?.fairnessAndAntiHoarding?.metrics || {};
  const hoardingList: any[] = summary?.fairnessAndAntiHoarding?.antiHoardingLeaderboard || [];
  const liveAlerts: any[] = summary?.liveAlerts || [];
  const heatmap: any[] = summary?.horizonHeatmap || [];

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs + Export */}
      <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {[
            { id: 'COMMAND', label: '📡 Live Occupancy & Queues' },
            { id: 'AUDIT', label: '🛡️ Audit & Security Logs' },
            { id: 'FAIRNESS', label: '⚖️ Fairness & Anti-Hoarding' },
            { id: 'HEALTH', label: '🩺 System & Jobs Health' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`px-4 py-2 rounded-xl transition cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#ffdb4d] text-slate-950 shadow-sm'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-amber-500/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            to="/tracking"
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-amber-300 hover:border-amber-400 font-bold transition"
          >
            🔥 Surge Simulator →
          </Link>
          <button
            onClick={handleExportCsv}
            disabled={exportingCsv}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition cursor-pointer disabled:opacity-50"
          >
            {exportingCsv ? 'Exporting...' : '⬇️ Export CSV Report'}
          </button>
          <button
            onClick={() => {
              if (subTab === 'AUDIT') fetchAuditLogs();
              else if (subTab === 'HEALTH') fetchSystemHealth();
              else fetchSummary();
            }}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500 font-bold cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : '🔄 Refresh'}
          </button>
        </div>
      </div>

      {/* 1. COMMAND CENTER: LIVE OCCUPANCY, HEATMAP, ALERTS, QUEUE SLA */}
      {subTab === 'COMMAND' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Checked-In Now', val: occ.checkedInNow ?? '—', sub: `of ${occ.totalSeats ?? 0} total seats`, color: 'text-emerald-400' },
              { label: 'Booked Active', val: occ.bookedActiveWindow ?? '—', sub: 'Awaiting desk scan', color: 'text-amber-300' },
              { label: 'Overstays', val: occ.overstayCount ?? '—', sub: 'Past valid_until', color: 'text-rose-400' },
              { label: 'No-Shows (>15m)', val: occ.noShowCount ?? '—', sub: 'Missed arrival scan', color: 'text-orange-400' },
              { label: 'Upcoming (3D)', val: occ.upcomingNext3Days ?? '—', sub: 'Future reservations', color: 'text-sky-400' },
              { label: 'Queue Waiting', val: (qTel.waitingNow ?? 0) + (qTel.offeredNow ?? 0), sub: `${qTel.offerConversionPct ?? 100}% offer claim rate`, color: 'text-[#ffdb4d]' },
            ].map((k) => (
              <div key={k.label} className="p-4 rounded-2xl bg-[#0e0e15] border border-slate-800 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k.label}</span>
                <div className={`text-2xl font-black font-mono ${k.color}`}>{k.val}</div>
                <span className="text-[10px] text-slate-500 block">{k.sub}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 3-Day Horizon Heatmap */}
            <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#ffdb4d]">
                  📅 3-Day Horizon Slot Utilization (IST)
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">Bookings overlapping each 6h band</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                      <th className="py-2 pr-3">Day</th>
                      <th className="py-2 px-2">12AM–6AM</th>
                      <th className="py-2 px-2">6AM–12PM</th>
                      <th className="py-2 px-2">12PM–6PM</th>
                      <th className="py-2 px-2">6PM–12AM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {heatmap.map((d: any) => (
                      <tr key={d.date} className="border-b border-slate-800/50">
                        <td className="py-2.5 pr-3 font-bold text-slate-200">
                          {d.label}
                          <span className="block text-[10px] font-mono text-slate-500">{d.date}</span>
                        </td>
                        {d.slots.map((s: any) => {
                          const cnt = Number(s.count || 0);
                          const badgeCls =
                            cnt === 0
                              ? 'bg-slate-900 text-slate-500 border-slate-800'
                              : cnt >= 20
                              ? 'bg-rose-950/70 text-rose-300 border-rose-700'
                              : cnt >= 5
                              ? 'bg-amber-950/60 text-amber-300 border-amber-700'
                              : 'bg-emerald-950/50 text-emerald-300 border-emerald-800';
                          return (
                            <td key={s.band} className="py-2 px-2">
                              <span className={`inline-flex px-2.5 py-1 rounded-lg border font-mono font-bold ${badgeCls}`}>
                                {cnt}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Overstay / Away / No-Show Feed */}
            <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-widest text-rose-400">
                  🚨 Overstay, Away &amp; No-Show Feed ({liveAlerts.length})
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">Live session exceptions</span>
              </div>
              {liveAlerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  ✅ Zero active overstays, extended breaks, or no-shows right now.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {liveAlerts.map((a: any) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            a.alert_type === 'OVERSTAY'
                              ? 'bg-rose-950 text-rose-300 border border-rose-800'
                              : a.alert_type === 'AWAY'
                              ? 'bg-amber-950 text-amber-300 border border-amber-800'
                              : 'bg-orange-950 text-orange-300 border border-orange-800'
                          }`}>
                            {a.alert_type} • {a.elapsed_minutes}m
                          </span>
                          <span className="font-bold text-white truncate">{a.student_name}</span>
                          <span className="font-mono text-[10px] text-slate-400">{a.seat_code}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 truncate">
                          {a.library_name} • Ref: <span className="font-mono">{a.booking_reference}</span> • 📞 {a.phone}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Temporary Step-Out Monitor */}
          <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Temporary Step-Out Students ({(summary?.temporaryOutList || []).length})
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Students currently stepped out; library desk validates their 4-digit Step-In Code on return.
                </p>
              </div>
            </div>
            {(summary?.temporaryOutList || []).length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500">No students are currently on temporary step-out.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                      <th className="py-2 px-3">Library</th>
                      <th className="py-2 px-3">Seat</th>
                      <th className="py-2 px-3">Student</th>
                      <th className="py-2 px-3">Reason</th>
                      <th className="py-2 px-3">Stepped Out At</th>
                      <th className="py-2 px-3">Checked In At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary?.temporaryOutList || []).map((t: any) => (
                      <tr key={t.id} className="border-b border-slate-800/50">
                        <td className="py-2 px-3 text-slate-200 font-sans font-semibold">{t.library_name}</td>
                        <td className="py-2 px-3 text-[#ffdb4d] font-bold">{t.seat_code || '—'}</td>
                        <td className="py-2 px-3 text-white">{t.student_name} {t.college_id_number ? `(${t.college_id_number})` : ''}</td>
                        <td className="py-2 px-3 text-amber-300">{t.stepped_out_reason || 'Break'} ({t.max_away_minutes || 45}m cap)</td>
                        <td className="py-2 px-3 text-slate-300">{t.stepped_out_at ? new Date(t.stepped_out_at).toLocaleTimeString() : '—'}</td>
                        <td className="py-2 px-3 text-slate-400">{t.checked_in_at ? new Date(t.checked_in_at).toLocaleTimeString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Global Waiting Queue SLA */}
          <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#ffdb4d]">
                  ⏳ Global Waiting Queue &amp; SLA Telemetry
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  7-Day Queue Outcomes: {qTel.claimed7d ?? 0} Claimed • {qTel.expired7d ?? 0} Expired • {qTel.cancelled7d ?? 0} Cancelled • Offer Conversion: <strong className="text-emerald-400">{qTel.offerConversionPct ?? 100}%</strong>
                </p>
              </div>
            </div>
            {(qTel.activeEntries || []).length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">No students waiting in queue across any library.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                      <th className="py-2 px-3">Library</th>
                      <th className="py-2 px-3">Student</th>
                      <th className="py-2 px-3">Preference</th>
                      <th className="py-2 px-3">Duration</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(qTel.activeEntries || []).map((q: any) => (
                      <tr key={q.id} className="border-b border-slate-800/50">
                        <td className="py-2 px-3 text-slate-200 font-sans font-semibold">{q.library_name}</td>
                        <td className="py-2 px-3 text-white">{q.student_name} {q.college_id_number ? `(${q.college_id_number})` : ''}</td>
                        <td className="py-2 px-3 text-slate-300">{q.seat_preference}</td>
                        <td className="py-2 px-3 text-slate-300">{q.requested_duration_minutes}m</td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            q.status === 'OFFERED' ? 'bg-emerald-950 text-emerald-300' : 'bg-amber-950 text-amber-300'
                          }`}>
                            {q.status}{q.offered_seat_code ? ` (${q.offered_seat_code})` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-400">{q.created_at ? new Date(q.created_at).toLocaleTimeString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. AUDIT LOG & GATE SECURITY CONSOLE */}
      {subTab === 'AUDIT' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Valid Scans (24h)', val: sec.successfulScans24h ?? 0, color: 'text-emerald-400' },
              { label: 'Invalid Sig (24h)', val: sec.invalidSignature24h ?? 0, color: 'text-rose-400' },
              { label: 'Early Blocked (24h)', val: sec.earlyCheckinBlocked24h ?? 0, color: 'text-amber-300' },
              { label: 'Expired Scans (24h)', val: sec.expiredScans24h ?? 0, color: 'text-orange-400' },
              { label: 'Duplicate Scans (24h)', val: sec.alreadyUsedScans24h ?? 0, color: 'text-sky-400' },
              { label: 'Force Releases (7d)', val: sec.forceReleases7d ?? 0, color: 'text-rose-300' },
            ].map((k) => (
              <div key={k.label} className="p-4 rounded-2xl bg-[#0e0e15] border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k.label}</span>
                <div className={`text-2xl font-black font-mono mt-1 ${k.color}`}>{k.val}</div>
              </div>
            ))}
          </div>

          <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                placeholder="Search booking ref, actor, action, library..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500"
              />
              <select
                value={auditLibId}
                onChange={(e) => setAuditLibId(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="">All Libraries</option>
                {libraries.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
              <select
                value={auditAction}
                onChange={(e) => setAuditAction(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="ALL">All Actions</option>
                <option value="CHECKOUT">CHECKOUT</option>
                <option value="SUCCESS">SCAN_SUCCESS</option>
                <option value="EARLY_CHECKIN_BLOCKED">EARLY_CHECKIN_BLOCKED</option>
                <option value="INVALID_SIGNATURE">INVALID_SIGNATURE</option>
                <option value="REDUCE_TIME">REDUCE_TIME</option>
                <option value="VACATE_SELF">VACATE_SELF</option>
                <option value="ADMIN_FORCE_RELEASE_AWAY">ADMIN_FORCE_RELEASE_AWAY</option>
              </select>
              <button
                onClick={fetchAuditLogs}
                className="px-4 py-2 rounded-xl bg-[#ffdb4d] text-slate-950 font-black text-xs cursor-pointer hover:bg-amber-400"
              >
                Filter Logs
              </button>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase sticky top-0 bg-[#0e0e15]">
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Library / Ref</th>
                    <th className="py-2.5 px-3">Booked / In / Out</th>
                    <th className="py-2.5 px-3">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((ev: any) => (
                    <tr key={`${ev.source}-${ev.event_id}`} className="border-b border-slate-800/50 hover:bg-slate-900/30">
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {ev.event_at ? new Date(ev.event_at).toLocaleString() : '—'}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ev.source === 'SCAN' ? 'bg-sky-950 text-sky-300' : 'bg-slate-800 text-slate-300'
                        }`}>
                          {ev.source}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-bold text-amber-300">{ev.action}</td>
                      <td className="py-2 px-3 text-slate-200">{ev.actor_name} ({ev.actor_role})</td>
                      <td className="py-2 px-3 text-slate-300">
                        {ev.library_name || 'Platform'}
                        {ev.booking_reference && <span className="block text-[10px] text-slate-500">Ref: {ev.booking_reference}</span>}
                      </td>
                      <td className="py-2 px-3 text-[10px] text-slate-300 whitespace-nowrap">
                        <div>Booked: {ev.booked_at ? new Date(ev.booked_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</div>
                        <div>In: {ev.checked_in_at ? new Date(ev.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</div>
                        <div>Out: {ev.actual_vacated_at ? new Date(ev.actual_vacated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ev.is_temporarily_out ? 'TEMP OUT' : '—'}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-400 max-w-xs truncate">{ev.detail || '—'}</td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">No matching audit or scan events found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. FAIRNESS, SURGE & ANTI-HOARDING */}
      {subTab === 'FAIRNESS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Fairness Index (Gini / Equality)</span>
              <div className="text-3xl font-black text-[#ffdb4d] font-mono mt-1">
                {fairnessMetrics.fairnessScore ?? fairnessMetrics.giniScore ?? '—'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Cross-campus allocation balance</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tracked Rejections</span>
              <div className="text-3xl font-black text-rose-400 font-mono mt-1">
                {summary?.fairnessAndAntiHoarding?.rejections?.totalRejections ?? 0}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Capacity / rule blocks logged</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Exam Priority &amp; Surge Console</span>
                <p className="text-xs text-slate-300 mt-1">Simulate 20k burst loads and toggle exam priority weights.</p>
              </div>
              <Link
                to="/tracking"
                className="mt-3 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#ffdb4d] text-slate-950 font-black text-xs hover:bg-amber-400"
              >
                Open Fairness &amp; Surge Simulator →
              </Link>
            </div>
          </div>

          <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#ffdb4d]">
              🕵️ 7-Day Anti-Hoarding &amp; Violation Leaderboard
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">Bookings (7d)</th>
                    <th className="py-2.5 px-3">Booked Hours (7d)</th>
                    <th className="py-2.5 px-3">No-Shows (7d)</th>
                    <th className="py-2.5 px-3">Cancelled (7d)</th>
                    <th className="py-2.5 px-3">Risk Signal</th>
                  </tr>
                </thead>
                <tbody>
                  {hoardingList.map((row: any) => {
                    const noShows = Number(row.no_shows_7d || 0);
                    const cancelled = Number(row.cancelled_7d || 0);
                    const mins = Number(row.booked_minutes_7d || 0);
                    const highRisk = noShows >= 2 || cancelled >= 3 || mins >= 1800;
                    return (
                      <tr key={row.student_id} className="border-b border-slate-800/50">
                        <td className="py-2.5 px-3 font-sans font-bold text-white">{row.student_name}</td>
                        <td className="py-2.5 px-3 text-slate-300">{row.total_bookings_7d}</td>
                        <td className="py-2.5 px-3 text-slate-300">{(mins / 60).toFixed(1)}h ({mins}m)</td>
                        <td className="py-2.5 px-3 text-rose-400 font-bold">{noShows}</td>
                        <td className="py-2.5 px-3 text-amber-300 font-bold">{cancelled}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            highRisk ? 'bg-rose-950 text-rose-300 border border-rose-800' : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          }`}>
                            {highRisk ? '⚠️ REVIEW' : 'NORMAL'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {hoardingList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">No 7-day student activity recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. SYSTEM HEALTH & SCHEDULER JOBS */}
      {subTab === 'HEALTH' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">PostgreSQL (Supabase)</span>
              <div className={`text-2xl font-black font-mono mt-1 ${sysHealth?.dbUp ? 'text-emerald-400' : 'text-rose-400'}`}>
                {sysHealth ? (sysHealth.dbUp ? `UP (${sysHealth.dbLatencyMs}ms)` : 'DOWN') : '—'}
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Redis / Lock Engine</span>
              <div className={`text-2xl font-black font-mono mt-1 ${sysHealth?.locks?.redisConnected ? 'text-emerald-400' : 'text-amber-300'}`}>
                {sysHealth ? (sysHealth.locks?.redisConnected ? `REDIS (${sysHealth.locks.redisLatencyMs}ms)` : 'FALLBACK MAP') : '—'}
              </div>
              <span className="text-[10px] text-slate-500 block mt-1">
                Active Locks: Redis {sysHealth?.locks?.redisActiveLocks ?? 0} / Fallback {sysHealth?.locks?.fallbackActiveLocks ?? 0}
              </span>
            </div>
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">JVM Heap Usage</span>
              <div className="text-2xl font-black text-sky-400 font-mono mt-1">
                {sysHealth ? `${sysHealth.jvmMemoryUsedMb} / ${sysHealth.jvmMemoryMaxMb} MB` : '—'}
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-[#0e0e15] border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Backend Uptime</span>
              <div className="text-2xl font-black text-[#ffdb4d] font-mono mt-1">
                {sysHealth ? `${Math.floor((sysHealth.uptimeSeconds || 0) / 60)}m ${(sysHealth.uptimeSeconds || 0) % 60}s` : '—'}
              </div>
            </div>
          </div>

          <div className="bg-[#0e0e15] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#ffdb4d]">
              ⚙️ Scheduled Background Jobs Heartbeat
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="py-2.5 px-3">Job Name</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Last Run</th>
                    <th className="py-2.5 px-3">Duration</th>
                    <th className="py-2.5 px-3">Total Runs</th>
                    <th className="py-2.5 px-3">Failures</th>
                  </tr>
                </thead>
                <tbody>
                  {(sysHealth?.scheduledJobs || []).map((job: any) => (
                    <tr key={job.jobName} className="border-b border-slate-800/50">
                      <td className="py-2.5 px-3 font-bold text-white">{job.jobName}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          job.status === 'HEALTHY' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                        }`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{job.lastRunAt ? new Date(job.lastRunAt).toLocaleString() : '—'}</td>
                      <td className="py-2.5 px-3 text-slate-300">{job.lastDurationMs} ms</td>
                      <td className="py-2.5 px-3 text-slate-300">{job.totalRuns}</td>
                      <td className="py-2.5 px-3 text-rose-400">{job.failureCount}</td>
                    </tr>
                  ))}
                  {(!sysHealth?.scheduledJobs || sysHealth.scheduledJobs.length === 0) && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">Waiting for first 60s scheduler heartbeat...</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
