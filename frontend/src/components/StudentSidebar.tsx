import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface StudentSidebarProps {
  activeItemId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function StudentSidebar({ activeItemId, isOpen, onClose }: StudentSidebarProps) {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();

  const navItems = [
    { id: 'dashboard', label: isHi ? 'होम' : 'Home', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
    ), href: '/dashboard?tab=dashboard' },
    { id: 'search',    label: isHi ? 'खोजें' : 'Search', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
    ), href: '/search' },
    { id: 'bookings',  label: isHi ? 'बुकिंग' : 'Bookings', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" /></svg>
    ), href: '/dashboard?tab=bookings' },
    { id: 'waitlists', label: isHi ? 'प्रतीक्षा सूची' : 'Waitlists', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>
    ), href: '/dashboard?tab=waitlists' },
    { id: 'wallet',  label: isHi ? 'भुगतान' : 'Payments', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
    ), href: '/dashboard?tab=wallet' },
    { id: 'books',     label: isHi ? 'किताबें' : 'Books', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477-4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
    ), href: '/dashboard?tab=books' },
    { id: 'complaints',label: isHi ? 'शिकायतें' : 'Complaints', icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
    ), href: '/dashboard?tab=complaints' },
  ];

  return (
    <>
      {/* ── SIDEBAR OVERLAY (mobile) ── */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* ── SIDEBAR ── */}
      <aside className={`
        fixed top-0 left-0 h-full w-72 z-50 flex flex-col
        bg-white dark:bg-[#0e0f1a] text-slate-800 dark:text-white border-r border-slate-200 dark:border-white/10 shadow-2xl lg:shadow-none
        transform transition-transform duration-300
        lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:z-auto lg:w-64 lg:shrink-0
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Sidebar header */}
        <div className="flex items-center justify-between px-5 pt-6 pb-4 border-b border-slate-200 dark:border-white/10">
          <Link to="/" className="flex items-center gap-3" onClick={onClose}>
            <img src="/eduglobin_logo.png" alt="EduGlobin" className="w-9 h-9 rounded-full object-cover border-2 border-[#ffdb4d] dark:bg-white p-0.5" onError={e => { (e.target as any).src = 'https://ui-avatars.com/api/?name=EG&background=ffdb4d&color=000&size=36'; }} />
            <span className="font-black text-lg tracking-tight text-black dark:text-white">EduGlobin</span>
          </Link>
          <button
            onClick={onClose}
            className="lg:hidden w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center text-slate-700 dark:text-white text-sm transition"
          >✕</button>
        </div>

        {/* Student profile mini card removed as per new design (now in header) */}

        {/* Nav links */}
        <nav className="flex-1 px-3 space-y-1.5 overflow-y-auto py-6">
          {navItems.map(item => {
            const isActive = item.id === activeItemId;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onClose();
                  navigate(item.href);
                }}
                className={`w-full flex items-center gap-4 px-4 py-3 rounded-xl text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#ffdb4d] text-black font-bold shadow-md'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#1a1a1a] font-medium'
                }`}
              >
                <span className={`flex items-center justify-center ${isActive ? 'text-black' : 'text-gray-400 dark:text-gray-500'}`}>
                  {item.icon}
                </span>
                <span className="text-sm leading-tight flex-1">{item.label}</span>
              </button>
            );
          })}

          <div className="border-t border-slate-200 dark:border-white/10 my-3" />

          <div className="border-t border-slate-200 dark:border-white/10 my-3" />

          <button
            onClick={async () => {
              const { signOutSafely } = await import('../lib/supabase');
              await signOutSafely();
              navigate('/');
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 font-bold transition cursor-pointer"
          >
            <span className="text-lg shrink-0">🚪</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm leading-tight">{isHi ? 'लॉग आउट' : 'Sign Out'}</p>
            </div>
          </button>
        </nav>
      </aside>
    </>
  );
}
