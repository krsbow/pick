import { seeded } from '@/lib/random';

const FLAKES = ['❄', '✦', '❅', '✧', '•'];
const COLORS = ['#E6CCB2', '#F2C94C', '#D64550', '#2C5E3B', '#cfe3e6'];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Gentle, deterministic snow & sparkle layer (SSR-safe). */
export default function Snowfall({ count = 22 }: { count?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const size = round2(8 + seeded(i + 1) * 14);
        return (
          <span
            key={i}
            className="snowflake"
            style={
              {
                left: `${round2(seeded(i + 50) * 100)}%`,
                fontSize: size,
                color: COLORS[i % COLORS.length],
                opacity: round2(0.35 + seeded(i + 9) * 0.4),
                animationDuration: `${round2(14 + seeded(i + 3) * 16)}s`,
                animationDelay: `${round2(-seeded(i + 7) * 30)}s`,
                '--drift': `${round2((seeded(i + 21) - 0.5) * 160)}px`,
              } as React.CSSProperties
            }
          >
            {FLAKES[i % FLAKES.length]}
          </span>
        );
      })}
    </div>
  );
}
