'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useId } from 'react';
import { hashString, seeded } from '@/lib/random';

const SLIP_COLORS = ['#FFFDF8', '#FCE4E4', '#E3EFE3', '#FFF3CC', '#F3E6D8', '#FFFFFF'];

// viewBox is 360 x 330
const VB_W = 360;
const VB_H = 330;
const BODY =
  'M102,64 C30,95 8,170 30,230 C50,285 115,305 180,305 C245,305 310,285 330,230 C352,170 330,95 258,64 Z';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Pile position for the i-th slip (fills from the bottom of the bowl upward). */
function pose(index: number) {
  const perRow = 7;
  const row = Math.floor(index / perRow);
  const j = index % perRow;
  const stagger = row % 2 ? 0.5 : 0;
  const y = 278 - row * 13 + (seeded(index + 1) - 0.5) * 6;
  const halfW = y > 180 ? 165 - (y - 180) * 0.6 : 165;
  const t = (j + stagger - (perRow - 1) / 2) / ((perRow - 1) / 2 + 0.5);
  const x = VB_W / 2 + t * halfW * 0.78 + (seeded(index + 11) - 0.5) * 8;
  return { left: round2((x / VB_W) * 100), top: round2((y / VB_H) * 100) };
}

function slipLook(key: string) {
  const h = hashString(key);
  return {
    rot: round2((seeded(h) - 0.5) * 70),
    color: SLIP_COLORS[Math.floor(seeded(h + 3) * SLIP_COLORS.length)],
    jx: round2((seeded(h + 5) - 0.5) * 2),
    jy: round2(seeded(h + 9)),
  };
}

export interface GlassBowlProps {
  slipKeys: string[];
  lid?: 'open' | 'closed';
  shaking?: boolean;
  interactive?: boolean;
  glow?: boolean;
  onPick?: (index: number) => void;
  className?: string;
}

export default function GlassBowl({
  slipKeys,
  lid = 'open',
  shaking = false,
  interactive = false,
  glow = false,
  onPick,
  className = '',
}: GlassBowlProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <div className={`relative mx-auto aspect-[360/330] w-full max-w-[400px] select-none ${className}`}>
      {glow && (
        <motion.div
          aria-hidden
          className="absolute inset-[6%] rounded-full bg-butter/50 blur-3xl"
          animate={{ opacity: [0.4, 0.9, 0.4], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      )}

      <motion.div
        className="absolute inset-0"
        style={{ originX: 0.5, originY: 0.9 }}
        animate={
          shaking
            ? { rotate: [0, -6, 5, -5, 6, -3, 0], x: [0, -7, 7, -5, 6, -3, 0], y: [0, -6, 0, -4, 0, -2, 0] }
            : { rotate: 0, x: 0, y: 0 }
        }
        transition={shaking ? { duration: 0.65, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.4 }}
      >
        {/* ---------- back of glass ---------- */}
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <radialGradient id={`back-${uid}`} cx="50%" cy="62%" r="62%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
              <stop offset="80%" stopColor="#d6e8ea" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#bcd6da" stopOpacity="0.6" />
            </radialGradient>
          </defs>
          {/* wooden coaster */}
          <ellipse cx="180" cy="314" rx="124" ry="13" fill="#C9A27E" />
          <ellipse cx="180" cy="311" rx="124" ry="12" fill="#E6CCB2" />
          <ellipse cx="180" cy="308" rx="92" ry="7" fill="#C9A27E" opacity="0.45" />
          <path d={BODY} fill={`url(#back-${uid})`} />
          <ellipse cx="180" cy="62" rx="78" ry="13" fill="none" stroke="#a9c9ce" strokeWidth="2" opacity="0.6" />
        </svg>

        {/* ---------- folded slips ---------- */}
        <div className="absolute inset-0">
          <AnimatePresence initial={false}>
            {slipKeys.map((key, index) => {
              const p = pose(index);
              const look = slipLook(key);
              return (
                <motion.div
                  key={key}
                  className="absolute aspect-[3/2] w-[11%]"
                  style={{ x: '-50%', y: '-50%', zIndex: index + 1 }}
                  initial={{ left: `${round2(50 + look.jx * 8)}%`, top: '-22%', opacity: 0, scale: 1.85, rotate: round2(look.rot - 40) }}
                  animate={{ left: `${p.left}%`, top: `${p.top}%`, opacity: 1, scale: 1, rotate: 0 }}
                  exit={{ top: `${p.top - 45}%`, scale: 2.4, opacity: 0, transition: { duration: 0.55, ease: 'easeOut' } }}
                  transition={{ type: 'spring', stiffness: 75, damping: 12, mass: 0.95 }}
                >
                  <motion.button
                    type="button"
                    tabIndex={interactive ? 0 : -1}
                    aria-label={interactive ? `Pick slip ${index + 1}` : undefined}
                    disabled={!interactive}
                    onClick={() => interactive && onPick?.(index)}
                    className={`slip block h-full w-full ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
                    style={{ '--slip-color': look.color } as React.CSSProperties}
                    animate={
                      shaking
                        ? {
                            x: [0, 14 * look.jx + 6, -10, 8 * look.jx, 0],
                            y: [0, -30 - look.jy * 40, -10, -24 - look.jy * 20, 0],
                            rotate: [look.rot, look.rot + 120, look.rot - 80, look.rot + 220, look.rot + 360],
                          }
                        : { x: 0, y: 0, rotate: look.rot }
                    }
                    transition={
                      shaking
                        ? { duration: 0.55 + look.jy * 0.35, repeat: Infinity, ease: 'easeInOut' }
                        : { type: 'spring', stiffness: 180, damping: 14 }
                    }
                    whileHover={interactive ? { scale: 1.3, y: -10, rotate: look.rot * 0.3 } : undefined}
                    whileTap={interactive ? { scale: 0.9 } : undefined}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* ---------- front of glass ---------- */}
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`front-${uid}`} x1="0" x2="1" y1="0" y2="0.3">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
              <stop offset="30%" stopColor="#ffffff" stopOpacity="0.06" />
              <stop offset="75%" stopColor="#ffffff" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#bcd6da" stopOpacity="0.3" />
            </linearGradient>
          </defs>
          <path d={BODY} fill={`url(#front-${uid})`} stroke="#9fc2c8" strokeWidth="2.5" strokeOpacity="0.85" />
          {/* highlights */}
          <path d="M58,118 C36,160 36,212 60,252" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity="0.6" />
          <path d="M86,96 C80,102 75,108 71,114" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.7" />
          <path d="M306,150 C316,182 313,212 300,240" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.35" />
          <path d="M120,292 C150,302 200,303 236,296" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.4" />
          {/* front rim */}
          <path d="M102,62 A78,13 0 0 0 258,62" stroke="#9fc2c8" strokeWidth="3.5" fill="none" />
          <path d="M120,70 A70,9 0 0 0 175,75" stroke="#fff" strokeWidth="2.5" fill="none" opacity="0.8" />
          {/* little bow sticker */}
          <g transform="translate(250 262) rotate(12)">
            <path d="M0,0 C-14,-12 -20,4 -6,4 Z" fill="#D64550" />
            <path d="M0,0 C14,-12 20,4 6,4 Z" fill="#D64550" />
            <path d="M-2,2 L-8,16 M2,2 L8,16" stroke="#D64550" strokeWidth="3.5" strokeLinecap="round" />
            <circle r="3.6" fill="#A8323C" />
          </g>
        </svg>

        {/* ---------- glass lid ---------- */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          initial={false}
          animate={
            lid === 'closed'
              ? { y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }
              : { y: '-16%', x: 0, rotate: 6, scale: 0.92, opacity: 0 }
          }
          transition={{ type: 'spring', stiffness: 140, damping: 14 }}
        >
          <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="h-full w-full" aria-hidden>
            <defs>
              <linearGradient id={`lid-${uid}`} x1="0" x2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="45%" stopColor="#e2f0f2" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#bcd6da" stopOpacity="0.75" />
              </linearGradient>
            </defs>
            <path d="M92,60 C98,26 262,26 268,60 Z" fill={`url(#lid-${uid})`} stroke="#9fc2c8" strokeWidth="2.5" />
            <ellipse cx="180" cy="60" rx="88" ry="12" fill={`url(#lid-${uid})`} stroke="#9fc2c8" strokeWidth="2.5" />
            <path d="M118,48 C128,38 150,34 166,33" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.9" />
            <rect x="174" y="24" width="12" height="10" rx="3" fill="#C9A27E" />
            <circle cx="180" cy="20" r="10" fill="#D64550" />
            <circle cx="176.5" cy="16.5" r="3" fill="#fff" opacity="0.7" />
          </svg>
        </motion.div>
      </motion.div>
    </div>
  );
}
