import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import RootLayout from './components/RootLayout';
import LandingPage from './pages/LandingPage';
import RoleSelectPage from './pages/RoleSelectPage';
import LoginPage from './pages/LoginPage';
import SearchPage from './pages/SearchPage';
import RecommendPage from './pages/RecommendPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import LibraryDetailPage from './pages/LibraryDetailPage';
import AdminPortalPage from './pages/AdminPortalPage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import BookingConfirmationPage from './pages/BookingConfirmationPage';
import OwnerPortalPage from './pages/OwnerPortalPage';
import AboutPage from './pages/AboutPage';
import TeamPage from './pages/TeamPage';
import FairnessSurgeTrackingPage from './pages/FairnessSurgeTrackingPage';
import ProtectedRoute from './components/ProtectedRoute';

function AdminPortalRoute() {
  return <AdminPortalPage />;
}

function UserOnlyLayout() {
  return <RootLayout />;
}

export const router = createBrowserRouter([
  // ── Admin portal: role-protected ────────────
  { path: '/admin-portal', element: <AdminPortalRoute /> },

  {
    path: '/',
    element: <UserOnlyLayout />,
    children: [
      { path: '', element: <LandingPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'team', element: <TeamPage /> },

      // ── Sub-theme 4 & 6 Fairness, Exam Priority & Surge Tracking (Admin strictly) ───────
      { path: 'tracking', element: <ProtectedRoute allowedRole="ADMIN"><FairnessSurgeTrackingPage /></ProtectedRoute> },
      { path: 'fairness-surge-tracking', element: <ProtectedRoute allowedRole="ADMIN"><FairnessSurgeTrackingPage /></ProtectedRoute> },

      // ── Role selection page ───────────────────────────────────────────
      { path: 'get-started', element: <RoleSelectPage /> },

      // ── Public student auth (locked to student tab) ───────────────────
      { path: 'student',        element: <LoginPage activeTabProp="student" lockedToTab /> },
      { path: 'student/signup', element: <LoginPage activeTabProp="student" isSignUpProp={true} lockedToTab /> },

      // ── Public owner auth (locked to owner tab) ───────────────────────
      { path: 'owner',        element: <LoginPage activeTabProp="owner" lockedToTab /> },
      { path: 'owner/signup', element: <LoginPage activeTabProp="owner" isSignUpProp={true} lockedToTab /> },

      // ── Legacy redirects ──────────────────────────────────────────────
      { path: 'login',            element: <Navigate to="/student" replace /> },
      { path: 'register',         element: <Navigate to="/get-started" replace /> },
      { path: 'register/student', element: <Navigate to="/student/signup" replace /> },
      { path: 'register/owner',   element: <Navigate to="/owner/signup" replace /> },
      { path: 'staff-portal',     element: <Navigate to="/admin-portal" replace /> },

      // ── App pages ─────────────────────────────────────────────────────
      { path: 'search',        element: <SearchPage /> },
      { path: 'recommend',     element: <RecommendPage /> },
      { path: 'library/:id',   element: <LibraryDetailPage /> },
      { path: 'library/:id/book', element: <LibraryDetailPage /> },
      { path: 'libraries/:id', element: <LibraryDetailPage /> },
      { path: 'libraries/:id/book', element: <LibraryDetailPage /> },
      { path: 'booking/:bookingId/confirmed', element: <BookingConfirmationPage /> },
      { path: 'dashboard',     element: <ProtectedRoute allowedRole="STUDENT"><StudentDashboardPage /></ProtectedRoute> },
      { path: 'owner/portal',  element: <ProtectedRoute allowedRole="LIBRARY_OWNER"><OwnerPortalPage /></ProtectedRoute> },
      { path: 'owner/dashboard', element: <ProtectedRoute allowedRole="LIBRARY_OWNER"><OwnerPortalPage /></ProtectedRoute> },
      { path: 'owner/onboarding', element: <ProtectedRoute allowedRole="LIBRARY_OWNER"><OwnerPortalPage /></ProtectedRoute> },
      { path: 'auth/callback', element: <AuthCallbackPage /> },
    ]
  }
]);
