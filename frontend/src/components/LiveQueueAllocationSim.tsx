import React, { useEffect, useMemo, useRef, useState } from 'react';

type Policy = 'FAIR' | 'FAIR_PAPER' | 'FCFS';
type Persona = 'EXAM_URGENT' | 'EXAM_LATER' | 'REGULAR' | 'CASUAL' | 'CHRONIC_NOSHOW' | 'BOT';

interface SimSeat {
  id: number;
  code: string;
  state: 'FREE' | 'BUFFER' | 'OFFERED' | 'IN_USE';
  occupant?: string;
  persona?: Persona;
  remainingMin: number;
  bufferMin: number;
  offerTtlMin?: number;
}

interface QueueStudent {
  id: number;
  name: string;
  persona: Persona;
  examDays: number | null;
  attendance: number; // 0..1
  usage7dHrs: number;
  requestedMin: number;
  waitedMin: number;
  joinedAtTick: number;
  boosted: boolean;
}

interface SimEvent {
  tick: number;
  text: string;
  kind: 'ALLOC' | 'VACATE' | 'OFFER' | 'BOOST' | 'INFO';
}

const PERSONA_META: Record<Persona, { label: string; color: string; examDays: number | null; att: number; usage: number; dur: number }> = {
  EXAM_URGENT:    { label: 'Exam Urgent',    color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', examDays: 5,    att: 0.94, usage: 6,  dur: 180 },
  EXAM_LATER:     { label: 'Exam Later',     color: 'bg-sky-500/20 text-sky-300 border-sky-500/40',             examDays: 45,   att: 0.82, usage: 10, dur: 150 },
  REGULAR:        { label: 'Regular',        color: 'bg-slate-700/60 text-slate-200 border-slate-600',          examDays: null, att: 0.78, usage: 12, dur: 120 },
  CASUAL:         { label: 'Casual',         color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',    examDays: null, att: 0.60, usage: 4,  dur: 90  },
  CHRONIC_NOSHOW: { label: 'Chronic NoShow', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40',       examDays: null, att: 0.18, usage: 18, dur: 240 },
  BOT:            { label: 'Bot / Hoarder',  color: 'bg-rose-500/20 text-rose-300 border-rose-500/40',          examDays: null, att: 0.04, usage: 32, dur: 300 },
};

const NAMES = ['Aarav', 'Ananya', 'Rohan', 'Priya', 'Kabir', 'Meera', 'Vikram', 'Sneha', 'Aditya', 'Neha', 'Karan', 'Ishita', 'Dev', 'Pooja'];

function computeScore(q: QueueStudent, policy: Policy): number {
  if (policy === 'FCFS') return -q.joinedAtTick;
  const ex = q.examDays === null ? 0 : 1 / (1 + Math.max(0, q.examDays));
  if (policy === 'FAIR_PAPER') {
    return 100 * ex + 20 * (1 - q.attendance) + 0.4 * q.waitedMin;
  }
  return 100 * ex + 20 * q.attendance + 0.4 * q.waitedMin - 1.0 * q.usage7dHrs;
}

function makeInitialSeats(): SimSeat[] {
  const codes = ['T1-01', 'T1-02', 'T1-03', 'T1-04', 'T2-01', 'T2-02', 'T2-03', 'T2-04', 'P-01', 'P-02', 'S1-01', 'S1-02'];
  const initialPersonas: Persona[] = ['REGULAR', 'EXAM_LATER', 'CASUAL', 'REGULAR', 'EXAM_URGENT', 'CHRONIC_NOSHOW', 'REGULAR', 'CASUAL', 'EXAM_LATER', 'REGULAR', 'CASUAL', 'REGULAR'];
  return codes.map((code, idx) => ({
    id: idx,
    code,
    state: idx < 10 ? 'IN_USE' : 'FREE',
    occupant: idx < 10 ? NAMES[idx % NAMES.length] : undefined,
    persona: idx < 10 ? initialPersonas[idx] : undefined,
    remainingMin: idx < 10 ? 15 + ((idx * 23) % 95) : 0,
    bufferMin: 0,
  }));
}

function makeInitialQueue(startId: number): QueueStudent[] {
  const seed: Array<{ name: string; persona: Persona; waitedMin: number; joinedAtTick: number }> = [
    { name: 'Bot-01', persona: 'BOT', waitedMin: 18, joinedAtTick: 1 },
    { name: 'Vikram', persona: 'CHRONIC_NOSHOW', waitedMin: 15, joinedAtTick: 2 },
    { name: 'Ananya', persona: 'EXAM_URGENT', waitedMin: 6, joinedAtTick: 4 },
    { name: 'Rohan', persona: 'REGULAR', waitedMin: 12, joinedAtTick: 3 },
    { name: 'Meera', persona: 'EXAM_LATER', waitedMin: 9, joinedAtTick: 5 },
  ];
  return seed.map((s, i) => {
    const meta = PERSONA_META[s.persona];
    return {
      id: startId + i,
      name: s.name,
      persona: s.persona,
      examDays: meta.examDays,
      attendance: meta.att,
      usage7dHrs: meta.usage,
      requestedMin: meta.dur,
      waitedMin: s.waitedMin,
      joinedAtTick: s.joinedAtTick,
      boosted: false,
    };
  });
}

export default function LiveQueueAllocationSim() {
  const [policy, setPolicy] = useState<Policy>('FAIR');
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState<1 | 2 | 5 | 36>(2);
  const [presentationMode, setPresentationMode] = useState(false);
  const [tick, setTick] = useState(10);
  const [seats, setSeats] = useState<SimSeat[]>(() => makeInitialSeats());
  const [queue, setQueue] = useState<QueueStudent[]>(() => makeInitialQueue(100));
  const [events, setEvents] = useState<SimEvent[]>([
    { tick: 10, kind: 'INFO', text: 'Simulation active: 10/12 seats occupied, 5 students in waiting queue.' },
  ]);
  const [stats, setStats] = useState<Record<Persona, { won: number; joined: number }>>({
    EXAM_URGENT: { won: 2, joined: 2 },
    EXAM_LATER: { won: 2, joined: 2 },
    REGULAR: { won: 4, joined: 4 },
    CASUAL: { won: 2, joined: 2 },
    CHRONIC_NOSHOW: { won: 1, joined: 2 },
    BOT: { won: 0, joined: 1 },
  });
  const nextIdRef = useRef(200);

  const rankedQueue = useMemo(() => {
    return [...queue].sort((a, b) => {
      if (a.boosted !== b.boosted) return a.boosted ? -1 : 1;
      const sa = computeScore(a, policy);
      const sb = computeScore(b, policy);
      if (sb !== sa) return sb - sa;
      return a.joinedAtTick - b.joinedAtTick;
    });
  }, [queue, policy]);

  const stepSimulation = () => {
    setTick((prevTick) => {
      const nextTick = prevTick + 1;
      const newEvents: SimEvent[] = [];

      setSeats((prevSeats) => {
        const updated = prevSeats.map((s) => ({ ...s }));

        // 1. Advance active sessions, buffers, and offers
        for (const s of updated) {
          if (s.state === 'IN_USE') {
            s.remainingMin -= 1;
            if (s.remainingMin <= 0) {
              newEvents.push({
                tick: nextTick,
                kind: 'VACATE',
                text: `Seat ${s.code} vacated by ${s.occupant} (${s.persona}). Entering 5m turnaround buffer.`,
              });
              s.state = 'BUFFER';
              s.bufferMin = 5;
              s.occupant = undefined;
              s.persona = undefined;
              s.remainingMin = 0;
            }
          } else if (s.state === 'BUFFER') {
            s.bufferMin -= 1;
            if (s.bufferMin <= 0) {
              s.state = 'FREE';
              s.bufferMin = 0;
            }
          } else if (s.state === 'OFFERED') {
            s.offerTtlMin = (s.offerTtlMin ?? 2) - 1;
            if (s.offerTtlMin <= 0) {
              s.state = 'IN_USE';
              newEvents.push({
                tick: nextTick,
                kind: 'ALLOC',
                text: `${s.occupant} claimed Seat ${s.code} (${s.remainingMin}m session started).`,
              });
            }
          }
        }

        // 2. Match FREE seats to top-ranked queue students
        setQueue((prevQueue) => {
          const nextQueue = prevQueue.map((q) => ({ ...q, waitedMin: q.waitedMin + 1 }));
          const sorted = [...nextQueue].sort((a, b) => {
            if (a.boosted !== b.boosted) return a.boosted ? -1 : 1;
            const sa = computeScore(a, policy);
            const sb = computeScore(b, policy);
            if (sb !== sa) return sb - sa;
            return a.joinedAtTick - b.joinedAtTick;
          });

          const removedIds = new Set<number>();
          for (const s of updated) {
            if (s.state !== 'FREE') continue;
            const candidate = sorted.find((q) => !removedIds.has(q.id));
            if (!candidate) break;

            removedIds.add(candidate.id);
            s.state = 'OFFERED';
            s.occupant = candidate.name;
            s.persona = candidate.persona;
            s.remainingMin = candidate.requestedMin;
            s.offerTtlMin = 1;

            newEvents.push({
              tick: nextTick,
              kind: 'OFFER',
              text: `[${policy}] Seat ${s.code} offered to ${candidate.name} (${candidate.persona}, score=${computeScore(candidate, policy).toFixed(1)}, waited ${candidate.waitedMin}m).`,
            });

            setStats((st) => ({
              ...st,
              [candidate.persona]: {
                won: st[candidate.persona].won + 1,
                joined: st[candidate.persona].joined,
              },
            }));
          }

          let remaining = nextQueue.filter((q) => !removedIds.has(q.id));

          // 3. Periodically spawn a realistic new arrival into the queue
          if (nextTick % 4 === 0 && remaining.length < 10) {
            const pool: Persona[] = ['EXAM_URGENT', 'EXAM_LATER', 'REGULAR', 'CASUAL', 'CHRONIC_NOSHOW', 'BOT'];
            const p = pool[(nextTick + remaining.length) % pool.length];
            const meta = PERSONA_META[p];
            const id = nextIdRef.current++;
            const name = p === 'BOT' ? `Bot-${id % 99}` : `${NAMES[id % NAMES.length]}-${id % 99}`;
            remaining = [
              ...remaining,
              {
                id,
                name,
                persona: p,
                examDays: meta.examDays,
                attendance: meta.att,
                usage7dHrs: meta.usage,
                requestedMin: meta.dur,
                waitedMin: 0,
                joinedAtTick: nextTick,
                boosted: false,
              },
            ];
            setStats((st) => ({
              ...st,
              [p]: { won: st[p].won, joined: st[p].joined + 1 },
            }));
          }

          return remaining;
        });

        return updated;
      });

      if (newEvents.length > 0) {
        setEvents((prev) => [...newEvents, ...prev].slice(0, 30));
      }
      return nextTick;
    });
  };

  useEffect(() => {
    if (!running) return;
    if (presentationMode && tick >= 4320) {
      setRunning(false);
      return;
    }
    const ms = speed === 36 ? 250 : speed === 5 ? 450 : speed === 2 ? 900 : 1600;
    const stepsPerTick = speed === 36 ? 9 : 1; // 9 sim-mins every 250ms = 36 sim-mins/sec -> 4320 mins (72h) in 120s
    const timer = setInterval(() => {
      for (let i = 0; i < stepsPerTick; i++) {
        stepSimulation();
      }
    }, ms);
    return () => clearInterval(timer);
  });

  const addStudent = (persona: Persona) => {
    const meta = PERSONA_META[persona];
    const id = nextIdRef.current++;
    const name = persona === 'BOT' ? `Bot-${id % 99}` : `${NAMES[id % NAMES.length]}-${id % 99}`;
    setQueue((prev) => [
      ...prev,
      {
        id,
        name,
        persona,
        examDays: meta.examDays,
        attendance: meta.att,
        usage7dHrs: meta.usage,
        requestedMin: meta.dur,
        waitedMin: 0,
        joinedAtTick: tick,
        boosted: false,
      },
    ]);
    setStats((st) => ({
      ...st,
      [persona]: { won: st[persona].won, joined: st[persona].joined + 1 },
    }));
    setEvents((prev) => [{ tick, kind: 'INFO' as const, text: `+ ${name} (${persona}) joined the waiting queue.` }, ...prev].slice(0, 30));
  };

  const vacateRandomSeat = () => {
    setSeats((prev) => {
      const idx = prev.findIndex((s) => s.state === 'IN_USE');
      if (idx === -1) return prev;
      const copy = [...prev];
      const target = copy[idx];
      setEvents((ev) => [{ tick, kind: 'VACATE' as const, text: `Manual vacate: Seat ${target.code} freed immediately.` }, ...ev].slice(0, 30));
      copy[idx] = { ...target, state: 'FREE', occupant: undefined, persona: undefined, remainingMin: 0, bufferMin: 0 };
      return copy;
    });
  };

  const toggleBoost = (id: number) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, boosted: !q.boosted } : q)));
    setEvents((ev) => [{ tick, kind: 'BOOST' as const, text: `Admin priority boost toggled for queue student #${id}.` }, ...ev].slice(0, 30));
  };

  const resetSim = () => {
    setTick(10);
    setPresentationMode(false);
    setSpeed(2);
    setSeats(makeInitialSeats());
    setQueue(makeInitialQueue(100));
    setEvents([{ tick: 10, kind: 'INFO', text: 'Simulation reset.' }]);
  };

  const startPresentation2Min = () => {
    setTick(0);
    setSeats(makeInitialSeats());
    setQueue(makeInitialQueue(100));
    setPresentationMode(true);
    setSpeed(36);
    setRunning(true);
    setEvents([{ tick: 0, kind: 'INFO', text: '🎬 2-Min Presentation Mode started: replaying 72h (4,320m) in 120s!' }]);
  };

  const occupiedCount = seats.filter((s) => s.state === 'IN_USE' || s.state === 'OFFERED').length;

  return (
    <section className="rounded-3xl border border-amber-500/30 bg-[#0d111d] p-6 space-y-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#ffdb4d]/15 text-[#ffdb4d] border border-[#ffdb4d]/30">
            Live Queue &amp; Allocation Simulator
          </span>
          <h2 className="text-xl font-black text-white mt-1.5">
            How Queue Allocation Works in Real Time (Day {Math.min(3, Math.floor(tick / 1440) + 1)}/3 · {String(Math.floor((tick % 1440) / 60)).padStart(2, '0')}:{String(tick % 60).padStart(2, '0')})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Watch how seats vacate, pass the 5-minute buffer, and rank waiting students under <strong className="text-white">{policy}</strong>.
          </p>
          {presentationMode && (
            <div className="mt-2 max-w-md space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-amber-300">
                <span>🎬 2-Min Presentation (72h Replay)</span>
                <span>{Math.min(100, Math.round((tick / 4320) * 100))}% ({Math.round((tick / 4320) * 120)}s / 120s)</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-[#ffdb4d] transition-all" style={{ width: `${Math.min(100, (tick / 4320) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startPresentation2Min}
            className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-[#ffdb4d] to-amber-400 text-slate-950 shadow-md cursor-pointer hover:from-amber-300 hover:to-amber-400"
          >
            🎬 2-Min Demo (72h)
          </button>
          {(['FAIR', 'FAIR_PAPER', 'FCFS'] as Policy[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPolicy(p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition ${
                policy === p
                  ? 'bg-[#ffdb4d] text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-400/50'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
              running ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {running ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            type="button"
            onClick={stepSimulation}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer hover:bg-slate-700"
          >
            ⏭ +1m
          </button>
          <button
            type="button"
            onClick={() => {
              setPresentationMode(false);
              setSpeed((s) => (s === 1 ? 2 : s === 2 ? 5 : 1));
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-mono font-bold bg-slate-800 text-amber-300 border border-slate-700 cursor-pointer"
          >
            {speed}x
          </button>
          <button
            type="button"
            onClick={resetSim}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-slate-400 border border-slate-800 cursor-pointer hover:text-white"
          >
            ↺ Reset
          </button>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => addStudent('EXAM_URGENT')} className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-900/60">
            + Exam Urgent Student
          </button>
          <button type="button" onClick={() => addStudent('CHRONIC_NOSHOW')} className="px-3 py-1.5 rounded-xl bg-amber-950/60 border border-amber-700/60 text-amber-300 text-xs font-bold cursor-pointer hover:bg-amber-900/60">
            + Chronic No-Show
          </button>
          <button type="button" onClick={() => addStudent('BOT')} className="px-3 py-1.5 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-300 text-xs font-bold cursor-pointer hover:bg-rose-900/60">
            + Bot Hoarder
          </button>
          <button type="button" onClick={vacateRandomSeat} className="px-3 py-1.5 rounded-xl bg-sky-950/60 border border-sky-700/60 text-sky-300 text-xs font-bold cursor-pointer hover:bg-sky-900/60">
            ⚡ Vacate a Seat Now
          </button>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono text-slate-300">
          <span>Occupancy: <strong className="text-[#ffdb4d]">{occupiedCount}/12</strong></span>
          <span>Queue Depth: <strong className="text-amber-300">{queue.length}</strong></span>
          <span>Exam Win: <strong className="text-emerald-400">{Math.round((stats.EXAM_URGENT.won / Math.max(1, stats.EXAM_URGENT.joined)) * 100)}%</strong></span>
          <span>Bot Win: <strong className="text-rose-400">{Math.round((stats.BOT.won / Math.max(1, stats.BOT.joined)) * 100)}%</strong></span>
        </div>
      </div>

      {/* Main 2-Column Live Grid: Seats + Ranked Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live 12-Seat Matrix */}
        <div className="lg:col-span-5 bg-[#090d16] border border-slate-800 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Live Seat Matrix (12 Desks)
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            {seats.map((s) => (
              <div
                key={s.id}
                className={`p-3 rounded-xl border text-xs transition ${
                  s.state === 'FREE'
                    ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-300'
                    : s.state === 'BUFFER'
                    ? 'bg-sky-950/40 border-sky-700/50 text-sky-300'
                    : s.state === 'OFFERED'
                    ? 'bg-amber-500/20 border-amber-400 text-[#ffdb4d]'
                    : 'bg-slate-900 border-slate-700 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between font-mono font-black">
                  <span>{s.code}</span>
                  <span className="text-[10px]">
                    {s.state === 'FREE' ? 'FREE' : s.state === 'BUFFER' ? `BUF ${s.bufferMin}m` : s.state === 'OFFERED' ? 'OFFER' : `${s.remainingMin}m`}
                  </span>
                </div>
                <div className="text-[11px] truncate mt-1 font-semibold">
                  {s.occupant ? s.occupant : s.state === 'BUFFER' ? 'Cleaning buffer' : 'Ready for queue'}
                </div>
                {s.persona && (
                  <div className="text-[9px] text-slate-400 truncate">{PERSONA_META[s.persona].label}</div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Live Ranked Queue */}
        <div className="lg:col-span-7 bg-[#090d16] border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffdb4d]">
              Ranked Waiting Queue ({rankedQueue.length} Waiting)
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              {policy === 'FAIR' && 'Score = 100·Exam + 20·Att + 0.4·Wait − 1.0·Usage7d'}
              {policy === 'FAIR_PAPER' && 'Score = 100·Exam + 20·(1−Att) + 0.4·Wait'}
              {policy === 'FCFS' && 'Strict Arrival Order (FIFO)'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                  <th className="py-2 pr-2">Rank</th>
                  <th className="py-2 pr-2">Student</th>
                  <th className="py-2 pr-2">Persona</th>
                  <th className="py-2 pr-2">Att / 7d</th>
                  <th className="py-2 pr-2">Wait</th>
                  <th className="py-2 pr-2">Score</th>
                  <th className="py-2 text-right">Owner</th>
                </tr>
              </thead>
              <tbody>
                {rankedQueue.map((q, idx) => (
                  <tr key={q.id} className="border-b border-slate-800/60">
                    <td className="py-2 pr-2 font-black text-[#ffdb4d]">#{idx + 1}</td>
                    <td className="py-2 pr-2 text-white font-sans font-bold">
                      {q.name}
                      {q.boosted && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px]">BOOST</span>}
                    </td>
                    <td className="py-2 pr-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-sans font-bold ${PERSONA_META[q.persona].color}`}>
                        {PERSONA_META[q.persona].label}
                      </span>
                    </td>
                    <td className="py-2 pr-2 text-slate-300">{Math.round(q.attendance * 100)}% / {q.usage7dHrs}h</td>
                    <td className="py-2 pr-2 text-amber-300">{q.waitedMin}m</td>
                    <td className="py-2 pr-2 font-bold text-emerald-400">{computeScore(q, policy).toFixed(1)}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => toggleBoost(q.id)}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-amber-500/20 text-[10px] font-bold text-slate-200 cursor-pointer"
                      >
                        {q.boosted ? 'Unboost' : '⬆️ Boost'}
                      </button>
                    </td>
                  </tr>
                ))}
                {rankedQueue.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">Queue empty — add students above to see allocation ranking.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Live Allocation Event Feed */}
      <div className="bg-[#090d16] border border-slate-800 rounded-2xl p-4 space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Live Allocation Event Stream</h3>
        <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11px]">
          {events.map((ev, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="text-slate-500 shrink-0">[t={ev.tick}m]</span>
              <span className={
                ev.kind === 'OFFER' ? 'text-[#ffdb4d] font-bold' :
                ev.kind === 'ALLOC' ? 'text-emerald-400 font-bold' :
                ev.kind === 'VACATE' ? 'text-sky-300' :
                ev.kind === 'BOOST' ? 'text-amber-300 font-bold' : 'text-slate-300'
              }>
                {ev.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
