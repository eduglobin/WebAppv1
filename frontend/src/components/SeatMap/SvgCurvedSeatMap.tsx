import React, { useState, useMemo } from 'react';
import { Seat, LayoutObject } from '../../pages/LibraryDetail/types';

interface SvgCurvedSeatMapProps {
  seats: Seat[];
  layoutObjects?: LayoutObject[];
  selectedSeat: Seat | null;
  onSelectSeat: (seat: Seat) => void;
  isDark?: boolean;
}

export default function SvgCurvedSeatMap({
  seats,
  layoutObjects = [],
  selectedSeat,
  onSelectSeat,
  isDark = true,
}: SvgCurvedSeatMapProps) {
  const [zoom, setZoom] = useState(1);
  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null);

  // Group seats by zone for quick stats
  const sofaSeats = useMemo(() => seats.filter(s => s.is_sofa || s.seatCode.startsWith('S')), [seats]);
  const podSeats = useMemo(() => seats.filter(s => s.seatCode.startsWith('P')), [seats]);
  const tableSeats = useMemo(() => seats.filter(s => s.seatCode.startsWith('T')), [seats]);
  const blockSeats = useMemo(() => seats.filter(s => s.seatCode.startsWith('B')), [seats]);
  const clusterSeats = useMemo(() => seats.filter(s => s.seatCode.startsWith('C') || s.seatCode.startsWith('R')), [seats]);

  // Center of round hall
  const cx = 500;
  const cy = 500;
  const radius = 440;

  const handleSeatClick = (seat: Seat) => {
    onSelectSeat(seat);
  };

  return (
    <div className={`relative w-full rounded-3xl border p-4 sm:p-6 transition-all select-none overflow-hidden ${
      isDark ? 'bg-[#0a0f1d] border-slate-800' : 'bg-white border-slate-200 shadow-xl'
    }`}>
      {/* MAP CONTROLS & HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">🏛️</span>
            <h3 className={`text-base font-extrabold tracking-tight ${isDark ? 'text-amber-50' : 'text-slate-900'}`}>
              Round Hall Architectural Blueprint
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              isDark ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-amber-50 text-amber-900 border-amber-300'
            }`}>
              {seats.length || 71} Bookable Spots • Polar Coordinate Layout
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Clockwise numbered from Main Gate (S: Sofas, P: Pods, T: Tables, B: Research Block, R/C: Reading Chairs)
          </p>
        </div>

        {/* ZOOM & CONTROLS */}
        <div className="flex items-center gap-2">
          <div className={`flex items-center rounded-xl border p-1 ${
            isDark ? 'bg-[#12192c] border-slate-700' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              onClick={() => setZoom(z => Math.max(0.7, z - 0.15))}
              className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors ${
                isDark ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-slate-200 text-slate-800'
              }`}
              title="Zoom Out"
            >
              −
            </button>
            <span className={`px-2 text-xs font-mono font-bold ${isDark ? 'text-amber-300' : 'text-slate-700'}`}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom(z => Math.min(1.8, z + 0.15))}
              className={`px-2.5 py-1 rounded-lg text-xs font-black transition-colors ${
                isDark ? 'hover:bg-slate-700 text-slate-200' : 'hover:bg-slate-200 text-slate-800'
              }`}
              title="Zoom In"
            >
              +
            </button>
            <button
              onClick={() => setZoom(1)}
              className={`ml-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-colors ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* SVG VIEWPORT CONTAINER */}
      <div className={`relative w-full aspect-square max-h-[680px] mx-auto rounded-2xl overflow-hidden border flex items-center justify-center ${
        isDark ? 'bg-[#0f1117] border-slate-800/80 shadow-inner' : 'bg-[#fcfdfd] border-slate-200 shadow-inner'
      }`}>
        <svg
          viewBox="45 45 910 910"
          className="w-full h-full select-none"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          <defs>
            {/* Grid Pattern */}
            <pattern id="archGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path 
                d="M 40 0 L 0 0 0 40" 
                fill="none" 
                stroke={isDark ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)'} 
                strokeWidth="1" 
              />
            </pattern>
            {/* Radial Glow */}
            <radialGradient id="hallGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? '#312e81' : '#e0e7ff'} stopOpacity={isDark ? '0.15' : '0.2'} />
              <stop offset="70%" stopColor={isDark ? '#0f172a' : '#f8fafc'} stopOpacity="0.02" />
              <stop offset="100%" stopColor="transparent" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Background Grid & Ambient Hall Fill */}
          <rect width="1000" height="1000" fill="url(#archGrid)" />
          <circle cx={cx} cy={cy} r={radius} fill="url(#hallGlow)" />

          {/* Concentric Architectural Guide Rings */}
          <circle cx={cx} cy={cy} r={220} fill="none" stroke={isDark ? '#1e293b' : '#e2e8f0'} strokeWidth="1" strokeDasharray="4 4" />
          <circle cx={cx} cy={cy} r={340} fill="none" stroke={isDark ? '#1e293b' : '#e2e8f0'} strokeWidth="1" strokeDasharray="4 4" />

          {/* OUTLINE: Circular Hall Outer Wall */}
          <circle 
            cx={cx} 
            cy={cy} 
            r={radius} 
            fill="none" 
            stroke={isDark ? '#64748b' : '#94a3b8'} 
            strokeWidth="3.5" 
          />

          {/* MAIN ENTRANCE GATE AT BOTTOM WITH DOWN ARROW */}
          <g transform={`translate(${cx}, ${cy + radius})`}>
            {/* Break opening in wall */}
            <circle cx="0" cy="0" r="16" fill={isDark ? '#0f1117' : '#fcfdfd'} />
            <line x1="-30" y1="0" x2="-10" y2="15" stroke={isDark ? '#e2e8f0' : '#334155'} strokeWidth="3" />
            <line x1="30" y1="0" x2="10" y2="15" stroke={isDark ? '#e2e8f0' : '#334155'} strokeWidth="3" />
            <circle cx="0" cy="18" r="12" fill={isDark ? '#1e293b' : '#e2e8f0'} />
            <text x="0" y="22" fill={isDark ? '#f8fafc' : '#0f172a'} fontSize="13" fontWeight="900" textAnchor="middle">
              ↓
            </text>
            <text x="0" y="44" fill={isDark ? '#cbd5e1' : '#475569'} fontSize="11" fontWeight="800" textAnchor="middle" letterSpacing="1">
              Gate
            </text>
          </g>

          {/* CENTER TEXT: Round hall Blueprint draft */}
          <text x={570} y={490} fill={isDark ? '#f8fafc' : '#0f172a'} fontSize="15" fontWeight="900" textAnchor="middle">
            Round hall
          </text>
          <text x={570} y={510} fill={isDark ? '#94a3b8' : '#64748b'} fontSize="11" fontWeight="600" textAnchor="middle">
            Blueprint draft
          </text>

          {/* BLUEPRINT BADGES (1, 2, 3, 4, 5, 6, 7) */}
          {[
            { num: '1', x: 575, y: 240 },
            { num: '2', x: 395, y: 680 },
            { num: '3', x: 440, y: 340 },
            { num: '4', x: 710, y: 260 },
            { num: '5', x: 480, y: 560 },
            { num: '6', x: 695, y: 875 },
            { num: '7', x: 645, y: 725 }
          ].map(b => (
            <g key={b.num} transform={`translate(${b.x}, ${b.y})`}>
              <circle cx="0" cy="0" r="11" fill={isDark ? '#334155' : '#cbd5e1'} opacity="0.85" />
              <text x="0" y="4" fill={isDark ? '#f8fafc' : '#0f172a'} fontSize="10" fontWeight="900" textAnchor="middle">
                {b.num}
              </text>
            </g>
          ))}

          {/* ZONE 2: LONG CURVED CRESCENT SOFA ON LEFT WALL */}
          <path
            d="M 370 460 C 340 540 340 650 395 720"
            fill="none"
            stroke="#5c6ac4"
            strokeWidth="24"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* ZONE 4: 4 STACKED CONFERENCE TABLES */}
          {[340, 450, 560, 670].map((ty, idx) => (
            <rect
              key={idx}
              x={675}
              y={ty - 22}
              width={90}
              height={44}
              rx={12}
              fill={isDark ? '#1e2433' : '#e2e8f0'}
              stroke={isDark ? '#334155' : '#94a3b8'}
              strokeWidth="1.5"
            />
          ))}

          {/* ZONE 3: 2 HORIZONTAL RECTANGLE SOFAS BELOW CHAIR BLOCK */}
          <rect x={410} y={503} width={60} height={24} rx={8} fill="#5c6ac4" opacity="0.85" />
          <rect x={410} y={543} width={60} height={24} rx={8} fill="#5c6ac4" opacity="0.85" />

          {/* ZONE 5: CIRCULAR DONUT RING SOFA AROUND CENTRAL TABLE */}
          <circle cx={450} cy={650} r={46} fill="none" stroke="#5c6ac4" strokeWidth="22" opacity="0.85" />
          <circle cx={450} cy={650} r={22} fill={isDark ? '#1e293b' : '#94a3b8'} />

          {/* ZONE 5: LOWER ROUND TABLE WITH 8 CHAIRS & DASHED BORDER */}
          <circle cx={450} cy={770} r={44} fill="none" stroke={isDark ? '#475569' : '#cbd5e1'} strokeWidth="1" strokeDasharray="3 3" />
          <circle cx={450} cy={770} r={14} fill={isDark ? '#334155' : '#94a3b8'} />

          {/* ZONE 6: DIAGONAL SOFA NEAR GATE */}
          <g transform="translate(710, 825) rotate(-35)">
            <rect x={-36} y={-14} width={72} height={28} rx={8} fill="#5c6ac4" opacity="0.85" />
          </g>

          {/* RENDER ALL INTERACTIVE SEATS */}
          {seats.map((seat) => {
            const px = (seat.pos_x ?? 0.5) * 1000;
            const py = (seat.pos_y ?? 0.5) * 1000;
            const isSelected = selectedSeat?.id === seat.id;
            const isHovered = hoveredSeat?.id === seat.id;
            const isTempOut = seat.status === 'TEMPORARY_OUT';
            const isBooked = seat.status === 'BOOKED' || seat.status === 'LOCKED' || seat.status === 'IN_USE' || (seat.status as string) === 'WAITING' || isTempOut;
            const isSofa = seat.is_sofa || seat.seatCode.startsWith('S');

            // Size: sofas are pills; chairs are circles or rounded squares
            const isBlockChair = seat.seatCode.startsWith('B');
            const w = isSofa ? 36 : (isBlockChair ? 22 : 21);
            const h = isSofa ? 20 : (isBlockChair ? 22 : 21);

            // Theme colors:
            // Purple for sofas (#5c6ac4), Teal/Emerald for chairs (#10b981)
            let fillColor = isSofa ? '#5c6ac4' : '#10b981';
            let strokeColor = isSofa ? '#4338ca' : '#059669';
            let textColor = '#ffffff';

            if (isSelected) {
              fillColor = '#ffdb4d';
              strokeColor = '#f59e0b';
              textColor = '#0f172a';
            } else if (isTempOut) {
              fillColor = '#f59e0b';
              strokeColor = '#d97706';
              textColor = '#0f172a';
            } else if (isBooked) {
              fillColor = isDark ? '#1e293b' : '#cbd5e1';
              strokeColor = isDark ? '#0f172a' : '#94a3b8';
              textColor = isDark ? '#475569' : '#64748b';
            }

            return (
              <g
                key={seat.id}
                transform={`translate(${px}, ${py}) rotate(${seat.rotation_deg ?? 0})`}
                onClick={() => handleSeatClick(seat)}
                onMouseEnter={() => setHoveredSeat(seat)}
                onMouseLeave={() => setHoveredSeat(null)}
                className="cursor-pointer"
              >
                {/* Static Selection / Hover Ring */}
                {(isSelected || isHovered) && (
                  <circle
                    cx="0"
                    cy="0"
                    r={isSofa ? 24 : 15}
                    fill="none"
                    stroke={isSelected ? '#ffdb4d' : '#f59e0b'}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    opacity={isSelected ? 0.95 : 0.7}
                  />
                )}

                {/* Seat Shape */}
                {isSofa ? (
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={7}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected || isHovered ? 2 : 1}
                  />
                ) : isBlockChair ? (
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={5}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected || isHovered ? 2 : 1}
                  />
                ) : (
                  <circle
                    cx="0"
                    cy="0"
                    r={w / 2}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected || isHovered ? 2 : 1}
                  />
                )}

                {/* Seat Code Text */}
                <text
                  x="0"
                  y="2.5"
                  fill={textColor}
                  fontSize={isSofa ? 8.5 : 7}
                  fontWeight="900"
                  textAnchor="middle"
                  pointerEvents="none"
                  fontFamily="system-ui, sans-serif"
                >
                  {isBooked ? '🔒' : seat.seatCode}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* STATIC SELECTED / HOVERED SEAT BAR */}
      <div className={`mt-3 px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
        isDark ? 'bg-[#12192c] border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
      }`}>
        {(selectedSeat || hoveredSeat) ? (() => {
          const active = selectedSeat || hoveredSeat!;
          return (
            <>
              <div className="flex items-center gap-2 font-bold">
                <span>{active.is_sofa ? '🛋️' : '🪑'}</span>
                <span className="text-amber-600 dark:text-[#ffdb4d] font-black">Seat {active.seatCode}</span>
                <span>•</span>
                <span>{active.is_sofa ? 'Luxury Sofa' : active.seatCode.startsWith('T') ? 'Conference Table Chair' : active.seatCode.startsWith('P') ? 'Round Pod Chair' : active.seatCode.startsWith('B') ? 'Research Desk' : 'Reading Ring Chair'}</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {active.status === 'AVAILABLE' ? '🟢 Available for booking' : `🔒 Status: ${active.status}`}
              </span>
            </>
          );
        })() : (
          <span className="text-[11px] text-slate-400">Click any seat in the Round Hall blueprint to select or inspect it.</span>
        )}
      </div>

      {/* BLUEPRINT STATS BAR */}
      <div className={`mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${
        isDark ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'
      }`}>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-[#10b981]" />
            <span>Available ({seats.filter(s => s.status === 'AVAILABLE').length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-md bg-[#5c6ac4]" />
            <span>Sofas ({sofaSeats.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-[#ffdb4d] border border-amber-500" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`w-3.5 h-3.5 rounded-full ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
            <span>Occupied ({seats.filter(s => s.status !== 'AVAILABLE').length})</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400">
          Click any green chair or purple sofa to select and book
        </div>
      </div>
    </div>
  );
}
