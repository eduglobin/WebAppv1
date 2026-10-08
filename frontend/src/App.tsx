import React, { useState, useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { ThemeProvider } from './theme/ThemeContext';
import './i18n'; // Initialises react-i18next translations

function App() {
  const [showSplash, setShowSplash] = useState(true);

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
    }, 1800); // 1.8s splash screen transition

    return () => clearTimeout(timer);
  }, []);

  return (
    <ThemeProvider>
      {showSplash ? (
        <div className="fixed inset-0 z-[10000] bg-[#0a0a0a] flex flex-col items-center justify-center transition-opacity duration-500">
          <div className="flex flex-col items-center justify-center animate-fade-in-up max-w-2xl text-center px-4">
            {/* Logo */}
            <img 
              src="/eduglobin_logo.png" 
              alt="EduGlobin Logo" 
              className="h-20 md:h-24 w-20 md:w-24 object-contain mb-8 select-none pointer-events-none invert grayscale" 
            />
            
            {/* Demo Label */}
            <p className="text-yellow-400 text-xs md:text-sm font-bold tracking-[0.2em] uppercase mb-4">
              Product Demo
            </p>

            {/* Brand Name with Yellow Line */}
            <div className="flex flex-col items-center mb-6">
              <h1 className="text-5xl md:text-6xl font-extrabold text-white tracking-tight select-none">
                EduGlobin
              </h1>
              <div className="w-16 h-1 bg-yellow-400 mt-4 rounded-full"></div>
            </div>

            {/* Tagline */}
            <p className="text-gray-300 text-sm md:text-base font-medium leading-relaxed">
              Students book seats in self-study libraries. Libraries run their day on one screen.
            </p>
          </div>
        </div>
      ) : (
        <RouterProvider router={router} />
      )}
    </ThemeProvider>
  );
}

export default App;