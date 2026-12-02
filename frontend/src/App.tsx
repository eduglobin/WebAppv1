import React, { useState, useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import './i18n'; // Initialises react-i18next translations

function SplashWrapper() {
  const [showSplash, setShowSplash] = useState(true);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    // Check if app has already loaded in this session to bypass on refresh
    const hasLoaded = sessionStorage.getItem('eduglobin_has_loaded');
    if (hasLoaded) {
      setShowSplash(false);
      return;
    }

    const timer = setTimeout(() => {
      setShowSplash(false);
      sessionStorage.setItem('eduglobin_has_loaded', 'true');
    }, 1500); // 1.5s smooth splash transition

    return () => clearTimeout(timer);
  }, []);

  if (!showSplash) {
    return <RouterProvider router={router} />;
  }

  return (
    <div className={`fixed inset-0 z-[10000] flex flex-col items-center justify-center transition-all duration-500 ${
      isDark ? 'bg-[#070b14] text-white' : 'bg-[#fcfaf7] text-slate-900'
    }`}>
      <div className="flex flex-col items-center justify-center max-w-2xl text-center px-4 animate-fade-in-up">
        {/* Logo */}
        <div className="relative mb-6">
          <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-amber-400/20 to-amber-500/10 p-1 flex items-center justify-center border border-amber-400/30 shadow-lg">
            <img 
              src="/eduglobin_logo.png" 
              alt="EduGlobin Logo" 
              className={`h-20 w-20 object-contain rounded-full ${isDark ? 'invert grayscale' : ''}`} 
            />
          </div>
          <div className="absolute -inset-2 rounded-full bg-amber-400/10 blur-xl pointer-events-none"></div>
        </div>

        {/* Brand Name with Golden Accent */}
        <div className="flex flex-col items-center mb-4">
          <h1 className={`text-5xl md:text-6xl font-black tracking-tight select-none ${
            isDark ? 'text-white' : 'text-slate-950'
          }`}>
            EduGlobin
          </h1>
          <div className="w-16 h-1 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 mt-3 rounded-full shadow-md shadow-amber-400/30"></div>
        </div>

        {/* Tagline */}
        <p className={`text-sm md:text-base font-semibold leading-relaxed max-w-md ${
          isDark ? 'text-slate-300' : 'text-slate-600'
        }`}>
          Students book seats in self-study libraries. Libraries run their day on one screen.
        </p>
      </div>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <SplashWrapper />
    </ThemeProvider>
  );
}

export default App;
