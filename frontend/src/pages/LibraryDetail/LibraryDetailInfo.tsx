import React from 'react';
import { LibraryInfo, Shift } from './types';
import { formatTime } from './helpers';
import { useTheme } from '../../theme/ThemeContext';

interface LibraryDetailInfoProps {
  library: LibraryInfo | null;
  shifts?: Shift[];
  activeShift?: Shift | null;
  shiftFreeSeats?: Record<string, number>;
  onBack: () => void;
  onBookSeat: () => void;
}

export default function LibraryDetailInfo({ 
  library, 
  shifts = [], 
  activeShift, 
  shiftFreeSeats = {}, 
  onBack, 
  onBookSeat 
}: LibraryDetailInfoProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const isInstitute = (library?.libraryCategory || library?.library_category) === 'INSTITUTE';
  const isGovernment = (library?.libraryCategory || library?.library_category) === 'GOVERNMENT';
  const isFree = Boolean(library?.isFree || library?.is_free || isInstitute || isGovernment);
  
  const totalSeats = library?.total_seats || 70;
  const libraryName = library?.name || 'Central Library - IIT Bhilai';
  const location = `${library?.locality || 'Kutelabhatha'}, ${library?.city || 'Bhilai'}`;
  const domain = library?.allowed_email_domain || library?.allowedEmailDomain || 'iitbhilai.ac.in';

  return (
    <div className={`w-full min-h-screen font-sans pb-36 transition-colors duration-200 ${
      isDark ? 'bg-[#0a0d14] text-slate-100' : 'bg-[#f8fafc] text-slate-900'
    }`}>
      {/* TOP BAR - THEME ADAPTIVE */}
      <div className={`backdrop-blur-md sticky top-0 z-20 shadow-md transition-colors duration-200 ${
        isDark 
          ? 'bg-[#0c1120]/90 border-b border-amber-500/20' 
          : 'bg-white/95 border-b border-slate-200'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <button 
            onClick={onBack} 
            className={`flex items-center gap-2 text-sm font-bold transition-colors p-2 -ml-2 rounded-xl ${
              isDark 
                ? 'text-amber-200/90 hover:text-amber-400 hover:bg-white/5' 
                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            <span>Back to Explorer</span>
          </button>
          
          <div className="flex items-center gap-3">
            {isInstitute && (
              <span className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 shadow-xs ${
                isDark 
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' 
                  : 'bg-amber-50 text-amber-900 border-amber-300'
              }`}>
                <span>🏛️</span> Institutional Campus Hub (@{domain})
              </span>
            )}
            <span className={`text-xs font-mono px-3 py-1 rounded-full border ${
              isDark 
                ? 'text-slate-400 bg-slate-900 border-slate-800' 
                : 'text-slate-600 bg-slate-100 border-slate-300'
            }`}>
              ID: {library?.id ? library.id.slice(0, 8) : '09e84007'}
            </span>

            {/* THEME TOGGLE BUTTON */}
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

      {/* MAIN HERO & INFO */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className={`rounded-3xl border p-6 sm:p-8 shadow-xl relative overflow-hidden mb-8 transition-colors duration-200 ${
          isDark 
            ? 'bg-[#111726] border-slate-800' 
            : 'bg-white border-slate-200'
        }`}>
          <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none"></div>

          <div className={`flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b ${
            isDark ? 'border-slate-800/80' : 'border-slate-200'
          }`}>
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${
                  isDark ? 'text-amber-50' : 'text-slate-900'
                }`}>
                  {libraryName}
                </h1>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  Verified Academic Infrastructure
                </span>
              </div>
              <p className={`text-sm sm:text-base flex items-center gap-2 ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}>
                <span className="text-amber-500 font-bold">📍</span> {location} • <span className={`font-semibold ${isDark ? 'text-amber-200' : 'text-slate-800'}`}>Permanent Campus</span> • <span className="text-amber-500 font-black">4.9 ★</span> (IIT Bhilai Verified)
              </p>
            </div>

            {/* LIVE SEATS COUNTER WIDGET */}
            <div className={`flex items-center gap-4 border p-4 rounded-2xl shadow-inner ${
              isDark 
                ? 'bg-[#161f33] border-slate-700/80' 
                : 'bg-slate-50 border-slate-200'
            }`}>
              <div className={`text-center px-4 border-r ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
                <div className={`text-3xl font-black ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>{totalSeats}</div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Seats</div>
              </div>
              <div className={`text-center px-4 border-r ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
                <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400">40</div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Available</div>
              </div>
              <div className="text-center px-4">
                <div className="text-3xl font-black text-rose-600 dark:text-rose-400">30</div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Occupied</div>
              </div>
            </div>
          </div>

          {/* POLICY BANNER */}
          <div className={`mt-6 p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark 
              ? 'bg-gradient-to-r from-amber-500/10 via-[#182035] to-[#111726] border-amber-500/30' 
              : 'bg-gradient-to-r from-amber-50 via-amber-100/40 to-white border-amber-300'
          }`}>
            <div className="flex items-start gap-3.5">
              <span className="text-3xl mt-0.5">📜</span>
              <div>
                <h4 className={`font-extrabold text-sm sm:text-base ${
                  isDark ? 'text-amber-100' : 'text-slate-900'
                }`}>
                  {isInstitute ? 'Institutional Academic Study Policy • IIT Bhilai' : 'Civic Study Policy'}
                </h4>
                <p className={`text-xs sm:text-sm mt-1 leading-relaxed ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}>
                  {isInstitute 
                    ? `100% Free reserved study seating for registered students and scholars with verified @${domain} email. Equipped with high-speed campus LAN, luxury foam sofas, collaborative study tables & silent cubicles.`
                    : 'Real-time biometric & QR occupancy tracking enabled.'}
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <span className={`text-xs font-black uppercase tracking-wider px-4 py-2 rounded-xl shadow-xs border ${
                isDark 
                  ? 'text-amber-300 bg-amber-500/20 border-amber-400/40' 
                  : 'text-amber-950 bg-amber-300 border-amber-400'
              }`}>
                {isFree ? '100% Free Campus Pass' : 'Subsidized Fees'}
              </span>
            </div>
          </div>

          {/* AMENITIES */}
          <div className="mt-8">
            <h3 className={`text-xs font-extrabold uppercase tracking-widest mb-4 ${
              isDark ? 'text-amber-400/80' : 'text-amber-700'
            }`}>
              Campus Infrastructure & Features
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {[
                { icon: '❄️', label: 'Central AC' },
                { icon: '📶', label: 'Campus Wi-Fi' },
                { icon: '⚡', label: 'Power Sockets' },
                { icon: '🛋️', label: 'Luxury Sofas' },
                { icon: '🤫', label: 'Silent Zone' },
                { icon: '🔒', label: '24/7 CCTV' },
              ].map((item, idx) => (
                <div key={idx} className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
                  isDark 
                    ? 'bg-[#161f33] border-slate-700/80 text-slate-200' 
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}>
                  <span className="text-2xl">{item.icon}</span>
                  <span className="text-xs sm:text-sm font-bold">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* DYNAMIC SHIFTS TABLE */}
        <div className={`rounded-3xl border p-6 sm:p-8 shadow-xl mb-8 transition-colors duration-200 ${
          isDark 
            ? 'bg-[#111726] border-slate-800' 
            : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className={`text-xl font-extrabold ${isDark ? 'text-amber-50' : 'text-slate-900'}`}>
                Configured Academic Shifts
              </h2>
              <p className="text-xs text-slate-500 mt-1">Live shift schedules configured under the institution's operating rules.</p>
            </div>
            <span className={`text-xs font-mono px-3 py-1.5 rounded-xl border ${
              isDark 
                ? 'text-amber-300 bg-amber-500/10 border-amber-500/30' 
                : 'text-amber-900 bg-amber-100 border-amber-300'
            }`}>
              {shifts.length > 0 ? `${shifts.length} Active Shifts` : '4 Daily Shifts'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className={`text-xs uppercase tracking-wider font-extrabold border-b ${
                  isDark 
                    ? 'text-amber-300/80 border-slate-800 bg-[#161f33]' 
                    : 'text-slate-700 border-slate-200 bg-slate-100'
                }`}>
                  <th className="py-3.5 px-4">Shift Name</th>
                  <th className="py-3.5 px-4">Operating Hours</th>
                  <th className="py-3.5 px-4">Monthly Rate</th>
                  <th className="py-3.5 px-4">Daily Rate</th>
                  <th className="py-3.5 px-4">Live Availability</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800/80' : 'divide-slate-200'}`}>
                {(shifts.length > 0 ? shifts : [
                  { id: '1', shift_name: 'Late Night Shift', start_time: '00:00:00', end_time: '06:00:00', monthly_price: 0, daily_price: 0 },
                  { id: '2', shift_name: 'Morning Academic Shift', start_time: '06:00:00', end_time: '12:00:00', monthly_price: 0, daily_price: 0 },
                  { id: '3', shift_name: 'Afternoon Research Shift', start_time: '12:00:00', end_time: '18:00:00', monthly_price: 0, daily_price: 0 },
                  { id: '4', shift_name: 'Evening / Night Shift', start_time: '18:00:00', end_time: '23:59:00', monthly_price: 0, daily_price: 0 },
                ]).map((shift, idx) => {
                  const freeCount = shiftFreeSeats[shift.id] ?? (idx === 0 ? 40 : totalSeats);
                  return (
                    <tr key={shift.id} className={`transition-colors ${
                      isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                    }`}>
                      <td className={`py-4 px-4 font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {shift.shift_name}
                      </td>
                      <td className={`py-4 px-4 font-mono text-xs ${isDark ? 'text-amber-200/90' : 'text-slate-600'}`}>
                        {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                      </td>
                      <td className="py-4 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                        {isFree ? 'FREE' : `₹${shift.monthly_price}`}
                      </td>
                      <td className={`py-4 px-4 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {isFree ? 'FREE' : `₹${shift.daily_price}`}
                      </td>
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                          {freeCount} seats free
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <button
                          onClick={onBookSeat}
                          className={`px-4 py-2 rounded-xl text-xs font-black transition-all shadow-md hover:scale-105 cursor-pointer ${
                            isDark 
                              ? 'bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950' 
                              : 'bg-[#ffdb4d] hover:bg-[#f59e0b] text-slate-950'
                          }`}
                        >
                          Select Shift →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* FULL WIDTH STICKY BOTTOM BAR - THEME MATCHED */}
      <div className={`fixed bottom-0 left-0 right-0 p-4 pb-safe z-30 shadow-2xl backdrop-blur-md transition-colors duration-200 ${
        isDark 
          ? 'bg-[#0c1120]/95 border-t border-amber-500/20 text-amber-50' 
          : 'bg-white/95 border-t border-slate-200 text-slate-900'
      }`}>
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <div className={`text-xl sm:text-2xl font-black ${isDark ? 'text-amber-50' : 'text-slate-900'}`}>
              {isFree ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <span>FREE</span>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                    isDark 
                      ? 'text-amber-300 bg-amber-500/10 border-amber-500/30' 
                      : 'text-amber-900 bg-amber-100 border-amber-300'
                  }`}>
                    Institutional Academic Access
                  </span>
                </span>
              ) : (
                <>₹800 <span className="text-sm text-slate-400 font-normal">/ month</span></>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isInstitute ? `Free study access for verified @${domain} students` : 'Online / Desk pay supported'}
            </div>
          </div>
          <button 
            onClick={onBookSeat} 
            className={`font-black rounded-2xl px-8 py-3.5 transition-all hover:scale-105 shadow-xl flex items-center gap-2 text-base cursor-pointer ${
              isDark 
                ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-amber-400/20' 
                : 'bg-[#ffdb4d] hover:bg-[#f59e0b] text-slate-950 shadow-amber-500/30'
            }`}
          >
            <span>Choose a Seat</span>
            <span>→</span>
          </button>
        </div>
      </div>
    </div>
  );
}