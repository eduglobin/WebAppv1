import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../components/Navbar';

export default function RoleSelectPage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#fcfaf7] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#fff7e0] via-[#fcfaf7] to-[#f7f2e7] dark:bg-[#070b14] dark:from-[#171206] dark:via-[#070b14] dark:to-[#070b14] text-slate-900 dark:text-slate-100 flex flex-col relative overflow-hidden transition-colors duration-300">

      {/* Decorative blobs */}
      <div className="absolute w-[500px] h-[500px] rounded-full bg-amber-400/15 dark:bg-amber-500/10 blur-3xl -top-20 -left-20 pointer-events-none"></div>
      <div className="absolute w-[500px] h-[500px] rounded-full bg-yellow-500/10 dark:bg-amber-600/10 blur-3xl bottom-20 -right-20 pointer-events-none"></div>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">

        {/* Brand header */}
        <div className="mb-10 flex flex-col items-center">
          <img
            src="/logov1.png"
            alt="EduGlobin Logo"
            className="h-20 w-20 object-cover rounded-full mb-3 select-none pointer-events-none border-2 border-[#ffdb4d] shadow-md shadow-amber-500/20"
          />
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight select-none flex items-center justify-center">
            <span className="text-slate-950 dark:text-white">Edu</span>
            <span className="bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-500 dark:from-[#ffdb4d] dark:to-amber-400 bg-clip-text text-transparent">Globin</span>
          </h1>
          <p className="mt-2 text-xs font-bold text-amber-800/70 dark:text-amber-300/60 uppercase tracking-widest">
            {t('tagline')}
          </p>
        </div>

        {/* Prompt */}
        <p className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-2">
          Who are you?
        </p>
        <p className="text-slate-500 dark:text-slate-400 text-sm mb-10">
          Choose your role to continue
        </p>

        {/* Role cards */}
        <div className="flex flex-col sm:flex-row gap-5 max-w-xl w-full mx-auto">

          {/* Student */}
          <Link
            to="/student"
            id="role-student"
            className="group flex-1 flex flex-col items-center gap-4 p-8 rounded-3xl
              bg-white dark:bg-[#0d111a]
              border-2 border-amber-500/25 dark:border-amber-500/20
              hover:border-amber-500 dark:hover:border-[#ffdb4d]
              hover:shadow-2xl hover:shadow-amber-500/15
              hover:-translate-y-1
              transition-all duration-300 cursor-pointer"
          >
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center text-3xl group-hover:scale-110 transition-transform duration-300">
              🎓
            </div>
            <div>
              <p className="font-extrabold text-xl text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-[#ffdb4d] transition-colors">
                I'm a Student
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Find & book your perfect study space
              </p>
            </div>
            <div className="mt-auto w-full py-2.5 rounded-xl bg-amber-500/0 group-hover:bg-gradient-to-r group-hover:from-[#ffdb4d] group-hover:to-amber-500 border border-amber-500/40 group-hover:border-transparent text-amber-700 dark:text-[#ffdb4d] group-hover:text-slate-950 text-sm font-black transition-all duration-300 text-center">
              Sign In / Sign Up →
            </div>
          </Link>

          {/* Library Owner */}
          <Link
            to="/owner"
            id="role-owner"
            className="group flex-1 flex flex-col items-center gap-4 p-8 rounded-3xl
              bg-white dark:bg-[#0d111a]
              border-2 border-amber-500/25 dark:border-amber-500/20
              hover:border-amber-500 dark:hover:border-[#ffdb4d]
              hover:shadow-2xl hover:shadow-amber-500/15
              hover:-translate-y-1
              transition-all duration-300 cursor-pointer"
          >
            <div className="w-16 h-16 rounded-2xl bg-slate-950 dark:bg-amber-500/15 text-[#ffdb4d] flex items-center justify-center text-3xl group-hover:scale-110 transition-transform duration-300">
              🏛️
            </div>
            <div>
              <p className="font-extrabold text-xl text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-[#ffdb4d] transition-colors">
                I'm a Library Owner
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                List and manage your library
              </p>
            </div>
            <div className="mt-auto w-full py-2.5 rounded-xl bg-amber-500/0 group-hover:bg-slate-950 dark:group-hover:bg-[#ffdb4d] border border-amber-500/40 group-hover:border-transparent text-amber-700 dark:text-[#ffdb4d] group-hover:text-[#ffdb4d] dark:group-hover:text-slate-950 text-sm font-black transition-all duration-300 text-center">
              Sign In / Sign Up →
            </div>
          </Link>
        </div>

        {/* Back */}
        <Link to="/" className="mt-10 text-xs text-slate-500 dark:text-white/40 hover:text-amber-700 dark:hover:text-[#ffdb4d] transition-colors">
          ← Back to Home
        </Link>
      </main>
    </div>
  );
}
