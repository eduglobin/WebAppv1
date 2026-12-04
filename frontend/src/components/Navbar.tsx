import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useTheme } from '../theme/ThemeContext';
import { supabase, signOutSafely } from '../lib/supabase';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';

interface NavbarProps {
  onToggleSidebar?: () => void;
}

export default function Navbar({ onToggleSidebar }: NavbarProps = {}) {
  const { t, i18n } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [showAllNotifsModal, setShowAllNotifsModal] = useState(false);
  const [notifications, setNotifications] = useState([
    { id: 1, title: 'Central Library Seat Reserved', desc: 'Your seat at Central Library - IIT Bhilai is confirmed.', time: 'Today, 10:30 AM', unread: true },
    { id: 2, title: 'Institutional Pass Active', desc: 'Free verified student study access via @iitbhilai.ac.in', time: 'Yesterday, 4:15 PM', unread: true },
    { id: 3, title: 'Architectural Blueprint Live', desc: 'Round Hall polar seat map is now available for direct booking.', time: '2 days ago', unread: false },
    { id: 4, title: 'Late Night Shift Available', desc: '12:00 AM - 06:00 AM nocturnal study shift is now unlocked.', time: '3 days ago', unread: false }
  ]);
  const unreadCount = notifications.filter(n => n.unread).length;
  const handleMarkAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, unread: false })));
  };
  const [session, setSession] = useState<any>(() => {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.includes('-auth-token') || key.includes('sb-'))) {
          const item = localStorage.getItem(key);
          if (item) {
            const parsed = JSON.parse(item);
            if (parsed && (parsed.access_token || parsed.currentSession)) {
              return parsed.currentSession || parsed;
            }
          }
        }
      }
    } catch (e) {}
    return null;
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifDropdownRef = useRef<HTMLDivElement>(null);

  const fetchRole = async (token: string) => {
    try {
      const res = await axios.get(`${API_BASE}/api/v1/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success && res.data?.data) {
        setUserRole(res.data.data.role);
        setUserEmail(res.data.data.email || '');
      }
    } catch (e) {
      // Fallback
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
      if (session) {
        setUserEmail(session.user.email || '');
        fetchRole(session.access_token);
      } else {
        setUserRole(null);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setAuthLoading(false);
      if (session) {
        setUserEmail(session.user.email || '');
        fetchRole(session.access_token);
      } else {
        setUserRole(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLanguageToggle = () => {
    const nextLang = i18n.language === 'en' ? 'hi' : 'en';
    i18n.changeLanguage(nextLang);
    localStorage.setItem('eduglobin_lang', nextLang);
  };

  const handleThemeToggle = () => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const handleSignOut = async () => {
    await signOutSafely();
    setUserRole(null);
    setSession(null);
    setProfileDropdownOpen(false);
    navigate('/');
  };

  const isStudent = session && userRole === 'STUDENT';
  const isOwner = session && userRole === 'LIBRARY_OWNER';
  const isAdmin = session && (userRole === 'SUPER_ADMIN' || userRole === 'STAFF');
  const isGuest = !session && !authLoading;

  return (
    <nav className="sticky top-0 z-50 bg-[#fcfaf7]/95 dark:bg-[#070b14]/95 border-b border-amber-500/20 dark:border-amber-500/20 backdrop-blur-md transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative flex items-center justify-between h-16">
          {/* Mobile hamburger menu button (LEFT on mobile) */}
          <div className="flex items-center md:hidden z-10">
            <button
              onClick={() => {
                if (onToggleSidebar) {
                  onToggleSidebar();
                } else {
                  setIsOpen(!isOpen);
                }
              }}
              className="inline-flex items-center justify-center p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Toggle Navigation Menu"
            >
              <span className="text-xl font-bold">{isOpen ? '✕' : '☰'}</span>
            </button>
          </div>

          {/* Logo & Brand Name (CENTER on mobile, LEFT on desktop) */}
          <div className="absolute left-1/2 -translate-x-1/2 md:static md:translate-x-0 flex-shrink-0 flex items-center z-0 md:z-auto">
            <Link to="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90 select-none">
              <img src="/eduglobin_logo.png" alt="EduGlobin" className="h-9 sm:h-10 w-9 sm:w-10 object-cover rounded-full border-2 border-[#ffdb4d] dark:bg-white p-0.5 shadow-sm" />
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight select-none flex items-center">
                <span className="text-slate-950 dark:text-white">Edu</span>
                <span className="text-amber-600 dark:text-[#ffdb4d]">Globin</span>
              </span>
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center space-x-6">
            {!isGuest && (
              <Link
                to="/search"
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium text-sm transition-colors"
              >
                Find Libraries
              </Link>
            )}

            {isStudent && (
              <Link
                to="/dashboard"
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-bold text-sm transition-colors"
              >
                Dashboard
              </Link>
            )}

            {isOwner && (
              <Link
                to="/owner/portal"
                className="text-amber-700 dark:text-[#ffdb4d] hover:text-amber-900 dark:hover:text-amber-300 font-bold text-sm transition-colors flex items-center gap-1.5"
              >
                <span>Owner Portal</span>
              </Link>
            )}

            {isAdmin && (
              <Link
                to="/admin-portal"
                className="text-rose-600 dark:text-rose-400 font-bold text-sm transition-colors flex items-center gap-1.5"
              >
                <span>Admin Portal</span>
              </Link>
            )}

            <Link
              to="/about"
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium text-sm transition-colors"
            >
              About EduGlobin
            </Link>

            

            {isAdmin && (
              <Link
                to="/tracking"
                className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold text-sm transition-colors flex items-center gap-1.5"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>Fairness & Surge</span>
              </Link>
            )}
          </div>

          {/* Mobile Right Controls: Language & Theme */}
          <div className="flex md:hidden items-center space-x-2 z-10">
            <button
              onClick={handleLanguageToggle}
              className="px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all font-bold text-xs"
              title="Change Language"
            >
              {i18n.language === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              onClick={handleThemeToggle}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-sm"
              title="Toggle Theme"
            >
              {resolvedTheme === 'dark' ? '☀️' : '🌙'}
            </button>
          </div>

          {/* Desktop Controls & Auth */}
          <div className="hidden md:flex items-center space-x-4">
            <button
              onClick={handleLanguageToggle}
              className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all font-bold text-xs"
              title="Change Language"
            >
              {i18n.language === 'en' ? 'हिन्दी' : 'EN'}
            </button>

            <button
              onClick={handleThemeToggle}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
              title="Toggle Theme"
            >
              {resolvedTheme === 'dark' ? '☀️' : '🌙'}
            </button>

            {isGuest && (
              <Link
                to="/get-started"
                id="nav-signin"
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#ffdb4d] via-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 text-sm font-black shadow-md shadow-amber-500/25 border border-amber-500/50 hover:shadow-lg transition-all cursor-pointer"
              >
                Sign In / Sign Up
              </Link>
            )}

            {!isGuest && (
              <div className="flex items-center gap-4">
                
                {/* NOTIFICATION BELL */}
                <div className="relative" ref={notifDropdownRef}>
                  <button onClick={() => setNotificationsOpen(!notificationsOpen)} className="relative text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors p-1" title="Notifications">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
                    {unreadCount > 0 && (
                      <span className="absolute top-0 right-0 flex h-3.5 w-3.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500 border-2 border-white dark:border-slate-950 text-[8px] font-bold text-white items-center justify-center">{unreadCount}</span>
                      </span>
                    )}
                  </button>
                  
                  {notificationsOpen && (
                    <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2 z-50">
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white">Notifications ({unreadCount} new)</h3>
                        <button onClick={handleMarkAllAsRead} className="text-[10px] font-bold text-amber-600 dark:text-[#ffdb4d] hover:underline cursor-pointer">Mark all as read</button>
                      </div>
                      <div className="max-h-[300px] overflow-y-auto">
                        {notifications.map(n => (
                          <div key={n.id} className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer border-b border-slate-100 dark:border-slate-800/50">
                            <p className="text-xs font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
                              {n.unread && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0"></span>}
                              <span>{n.title}</span>
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 pl-4">{n.desc}</p>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 pl-4 mt-0.5">{n.time}</p>
                          </div>
                        ))}
                      </div>
                      <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 text-center">
                        <button onClick={() => { setNotificationsOpen(false); setShowAllNotifsModal(true); }} className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer transition-colors">
                          View All Notifications (Past 3 Days) &rarr;
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative" ref={dropdownRef}>
                  <button
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#ffdb4d] to-amber-500 text-slate-950 flex items-center justify-center text-[10px] font-black">
                      {(userEmail ? userEmail.charAt(0).toUpperCase() : 'S')}
                    </span>
                    <span>Account</span>
                    <span className="text-[10px]">▼</span>
                  </button>

                  {profileDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#0d111a] border border-amber-500/20 shadow-xl py-2 z-50 text-xs">
                      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{userEmail ? userEmail.split('@')[0] : 'Student'}</p>
                        <p className="text-[10px] text-amber-600 dark:text-[#ffdb4d] font-semibold uppercase">
                          {userRole || 'Logged In Account'}
                        </p>
                      </div>

                      {userRole === 'LIBRARY_OWNER' ? (
                        <Link
                          to="/owner/portal?tab=onboarding"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="block px-4 py-2.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition font-medium"
                        >
                          Profile &amp; Library Settings
                        </Link>
                      ) : (
                        <Link
                          to="/dashboard"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="block px-4 py-2.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        >
                          Student Dashboard
                        </Link>
                      )}

                      <div className="border-t border-slate-100 dark:border-slate-800 my-1"></div>

                      <button
                        onClick={handleSignOut}
                        className="w-full text-left px-4 py-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 font-bold transition cursor-pointer flex items-center justify-between"
                      >
                        <span>Sign Out</span>
                        <span className="text-[10px] text-rose-400">Logout</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Drawer (Slide-Over Sidebar matching screenshot) */}
      {isOpen && (
        <div className="md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-40 transition-opacity"
            onClick={() => setIsOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 w-72 sm:w-80 bg-[#0b0e14] border-r border-amber-500/20 text-slate-100 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-800/80">
              <Link to="/" onClick={() => setIsOpen(false)} className="flex items-center gap-2">
                <img src="/eduglobin_logo.png" alt="EduGlobin" className="h-8 w-8 object-cover rounded-full border border-[#ffdb4d]" />
                <span className="text-lg font-black tracking-tight font-headers">
                  <span className="text-white">Edu</span>
                  <span className="text-[#ffdb4d]">Globin</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-sm font-bold transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 border-b border-slate-800/80 bg-slate-900/40 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ffdb4d] to-amber-500 text-slate-950 font-black text-sm flex items-center justify-center shrink-0 shadow-md shadow-amber-500/30">
                {userEmail ? userEmail.charAt(0).toUpperCase() : (isGuest ? 'G' : 'S')}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-white truncate">
                  {userRole === 'STUDENT' ? 'Student' : userRole === 'LIBRARY_OWNER' ? 'Library Owner' : userRole === 'SUPER_ADMIN' ? 'Super Admin' : (userEmail ? 'User' : 'Student')}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {userEmail || 'student@eduglobin.com'}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1 font-medium text-xs sm:text-sm">
              {!isGuest && (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-amber-500/15 text-amber-300 font-extrabold border-l-4 border-[#ffdb4d] shadow-sm transition"
                  >
                    <span className="text-base">🏠</span>
                    <span>Dashboard</span>
                  </Link>

                  <Link
                    to="/search"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
                  >
                    <span className="text-base">🔍</span>
                    <span>Find Libraries</span>
                  </Link>

                  <Link
                    to="/recommend"
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
                  >
                    <span className="text-base">⭐</span>
                    <span>Recommender</span>
                  </Link>
                </>
              )}

              <Link
                to="/dashboard?tab=bookings"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">📅</span>
                <span>My Bookings</span>
              </Link>

              <Link
                to="/dashboard?tab=passes"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">📄</span>
                <span>Active Passes</span>
              </Link>

              <Link
                to="/dashboard?tab=wallet"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">👛</span>
                <span>Spendings &amp; Wallet</span>
              </Link>

              <Link
                to="/dashboard?tab=privacy"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-3 rounded-2xl text-slate-300 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">⚙️</span>
                <span>Settings</span>
              </Link>

              <div className="my-3 border-t border-slate-800/80" />

              <Link
                to="/about"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">❓</span>
                <span>About Us</span>
              </Link>

              

              {isAdmin && (
              <Link
                to="/tracking"
                className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold text-sm transition-colors flex items-center gap-1.5"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>Fairness & Surge</span>
              </Link>
            )}

              <Link
                to="/"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">🏢</span>
                <span>About EduGlobin</span>
              </Link>

              <a
                href="mailto:support@eduglobin.com"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
              >
                <span className="text-base">💬</span>
                <span>Give Feedback</span>
              </a>

              {!isGuest && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    handleSignOut();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-rose-500 hover:bg-rose-500/10 font-extrabold transition cursor-pointer text-left"
                >
                  <span className="text-base">🚪</span>
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            <div className="p-4 border-t border-slate-800/80 bg-gradient-to-br from-amber-950/30 to-slate-950">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-[#ffdb4d] flex items-center justify-center text-xl shrink-0 border border-amber-500/30">
                  📚
                </div>
                <div>
                  <h4 className="text-xs font-black text-white font-headers">A Better Place to Study</h4>
                  <p className="text-[10px] text-slate-400 italic">Discover. Book. Study. Grow.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}