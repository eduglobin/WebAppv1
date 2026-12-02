import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function TeamPage() {
  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#070b14] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-300">
      <Navbar />

      {/* Background Decorative Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute w-[600px] h-[600px] rounded-full bg-indigo-600/10 dark:bg-indigo-600/15 blur-3xl -top-40 -left-20"></div>
        <div className="absolute w-[500px] h-[500px] rounded-full bg-emerald-600/10 dark:bg-emerald-600/15 blur-3xl top-1/3 -right-20"></div>
      </div>

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        {/* Hero Section */}
        <div className="text-center space-y-4 pt-4">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 shadow-sm">
            <span>🏛️ Academic Project Team</span>
            <span>·</span>
            <span>IIT Bhilai</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white font-headers max-w-3xl mx-auto leading-tight">
            Meet the Team Behind <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">EduGlobin</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Designed, architected, and evaluated under the project theme <strong>Booking Systems: Fair Allocation, Concurrency & Surge Protection</strong> (Sub-themes 1, 4 & 6).
          </p>
        </div>

        {/* ═════════════════════════════════════════════════════════════════════ */}
        {/* MENTOR & FACULTY ADVISOR TRIBUTE (DR. GAGAN SIR)                     */}
        {/* ═════════════════════════════════════════════════════════════════════ */}
        <section className="relative rounded-3xl border border-indigo-200 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/80 dark:from-indigo-950/30 dark:via-[#0c1220] dark:to-violet-950/30 p-8 sm:p-12 shadow-xl shadow-indigo-500/5 overflow-hidden">
          {/* Subtle watermarked badge */}
          <div className="absolute top-0 right-0 p-8 opacity-5 dark:opacity-10 pointer-events-none text-9xl">
            🎓
          </div>

          <div className="flex flex-col lg:flex-row items-center gap-8 lg:gap-12 relative z-10">
            {/* Dr. Gagan Sir Portrait Card */}
            <div className="flex flex-col items-center text-center shrink-0">
              <div className="relative group">
                <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 p-1.5 shadow-2xl shadow-indigo-600/30">
                  <div className="w-full h-full rounded-[14px] bg-slate-900 overflow-hidden relative flex items-center justify-center">
                    <img
                      src="/dr_gagan_sir.jpg"
                      alt="Dr. Gagan Raj Gupta"
                      className="w-full h-full object-cover object-top"
                      onError={(e) => {
                        // Fallback SVG avatar if local file is loading
                        (e.target as HTMLElement).style.display = 'none';
                        const parent = (e.target as HTMLElement).parentElement;
                        if (parent && !parent.querySelector('.avatar-fallback')) {
                          const fallback = document.createElement('div');
                          fallback.className = 'avatar-fallback w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-indigo-900 via-slate-900 to-violet-950 text-white p-4';
                          fallback.innerHTML = '<span class="text-5xl mb-2">👨‍🏫</span><span class="text-xs font-black tracking-wider text-indigo-300 uppercase">Dr. Gagan Gupta</span>';
                          parent.appendChild(fallback);
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-black uppercase tracking-wider shadow-md whitespace-nowrap">
                  Project Mentor & Advisor
                </div>
              </div>

              <h2 className="mt-6 text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                Dr. Gagan Raj Gupta
              </h2>
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                Associate Professor
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dept. of Computer Science & Engineering
              </p>
              <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                Indian Institute of Technology Bhilai (IIT Bhilai)
              </p>
            </div>

            {/* Gratitude & Mentorship Content */}
            <div className="space-y-4 text-left flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80">
                <span>🙏 Sincere Appreciation & Gratitude</span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-headers">
                Mentorship & Architectural Guidance
              </h3>

              <blockquote className="border-l-4 border-indigo-500 pl-4 py-1 text-sm sm:text-base italic text-slate-700 dark:text-slate-200 leading-relaxed bg-indigo-50/50 dark:bg-indigo-950/20 rounded-r-xl p-4">
                "We extend our profound thanks and heartfelt gratitude to <strong>Dr. Gagan Sir</strong> for his invaluable guidance, inspiring classroom discussions, and architectural critique throughout this project. His deep insights into distributed concurrency, queueing theory, fair-share scheduling policies, and computer network-inspired surge protection served as the cornerstone for the EduGlobin booking system."
              </blockquote>

              <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#12192c]/80 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 block mb-1">⚖️ Queuing & Fairness Theory:</span>
                  Guided the implementation of Jain's Fairness Index metric and starvation-free waitlist prioritization.
                </div>
                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#12192c]/80 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <span className="font-bold text-violet-600 dark:text-violet-400 block mb-1">⚡ Surge & Congestion Control:</span>
                  Inspired the token-bucket rate limiting and Random Early Detection (RED) surge rejection telemetry.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═════════════════════════════════════════════════════════════════════ */}
        {/* SUB-THEMES COVERAGE SUMMARY                                         */}
        {/* ═════════════════════════════════════════════════════════════════════ */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-headers">
              Project Coverage: Evaluated Sub-Themes
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              EduGlobin comprehensively implements and benchmarks three pivotal sub-themes under the Booking Systems theme.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Sub-theme 1 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xl font-bold">
                01
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Sub-theme 1: Virtual Queues & 2-Step Payment
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Atomic Redis distributed lock guarantees <strong>7-minute checkout hold + 2-minute confirmation fallback</strong>. Prevents duplicate seat allocations under 200+ concurrent contenders.
              </p>
              <div className="text-[11px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                ✓ Validated: 0 Double Bookings
              </div>
            </div>

            {/* Sub-theme 4 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center text-xl font-bold">
                04
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Sub-theme 4: Fairness & Exam-Proximity Priority
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Penalizes frequent past seat monopolizers while promoting starved applicants. Integrates institute-enabled <strong>Exam-Proximity Index</strong> prioritizing students with exams in &lt;24h.
              </p>
              <div className="text-[11px] font-black text-violet-600 dark:text-violet-400 uppercase tracking-wider">
                ✓ Jain's Fairness Index: 0.940
              </div>
            </div>

            {/* Sub-theme 6 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xl font-bold">
                06
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Sub-theme 6: Rejection Telemetry & Surge Protection
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Evaluates user-chance fairness, logs categorized rejections, compensates rejected contenders with <strong>Surge Wallet Credits</strong>, and applies Computer Network Token Bucket rate limiting.
              </p>
              <div className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                ✓ Benchmarked: 20,000 Users
              </div>
            </div>
          </div>
        </section>

        {/* ═════════════════════════════════════════════════════════════════════ */}
        {/* STUDENT ENGINEERING TEAM MEMBERS                                    */}
        {/* ═════════════════════════════════════════════════════════════════════ */}
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-headers">
              Core Engineering Team
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Architecture, distributed concurrency testing, and full-stack development.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Member 1 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl font-bold mb-4">
                👨‍💻
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Aditya Yadav
              </h3>
              <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold mb-2">
                Distributed Systems & Full-Stack Lead
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Architected the FairShare queue algorithm, 7-minute atomic Redis lock engine, Spring Boot 3.4 virtual threads, and React responsive dashboard.
              </p>
            </div>

            {/* Member 2 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center text-2xl font-bold mb-4">
                ⚙️
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Queue & Simulator Engineering
              </h3>
              <p className="text-xs text-violet-600 dark:text-violet-400 font-bold mb-2">
                Concurrency, Traces & Benchmark Suite
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Implemented the 20,000-user synthetic load simulator, 200-concurrency double-booking verification tests, and Jain's index calculation pipeline.
              </p>
            </div>

            {/* Member 3 */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0c1220] border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-2xl font-bold mb-4">
                🛡️
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Institute & Circulation ERP
              </h3>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mb-2">
                Domain Auto-Registration & Visit Telemetry
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Engineered the Case 1/Case 2 institution domain onboarding, daily book issue/return ledger, and temporary exit efficiency tracking.
              </p>
            </div>
          </div>
        </section>

        {/* CTA Back to Live Tracking */}
        <div className="text-center pt-4">
          <Link
            to="/tracking"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition"
          >
            <span>View Live Fairness & Surge Telemetry ➜</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
