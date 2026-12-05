'use client';

import { useRef } from 'react';
import { sfx } from '@/lib/sound';

export const REACTION_EMOJIS = ['👀', '🎄', '✨', '🎁', '🤭', '❄️'] as const;

export interface FloatingReaction {
  id: string;
  emoji: string;
  left: number;
  sway: number;
  rot: number;
}

export function createFloatingReaction(emoji: string, id?: string): FloatingReaction {
  return {
    id: id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    emoji,
    left: 12 + Math.random() * 76,
    sway: (Math.random() - 0.5) * 90,
    rot: (Math.random() - 0.5) * 36,
  };
}

export function FloatingReactionsOverlay({ items }: { items: FloatingReaction[] }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {items.map((item) => (
        <span
          key={item.id}
          className="float-emoji"
          style={
            {
              left: `${item.left}%`,
              '--sway': `${item.sway}px`,
              '--rot': `${item.rot}deg`,
            } as React.CSSProperties
          }
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}

export function ReactionBar({ onReact, disabled = false }: { onReact: (emoji: string) => void; disabled?: boolean }) {
  const lastClickRef = useRef(0);

  function handleClick(emoji: string) {
    const now = Date.now();
    if (disabled || now - lastClickRef.current < 180) return;
    lastClickRef.current = now;
    sfx.pop();
    onReact(emoji);
  }

  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-ginger bg-white/85 px-3 py-1.5 shadow-sm">
      <span className="hidden pl-1 text-xs font-extrabold uppercase tracking-wider text-cocoa/50 sm:inline">Cheer:</span>
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          disabled={disabled}
          onClick={() => handleClick(emoji)}
          aria-label={`Send ${emoji} reaction`}
          className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition hover:-translate-y-1 hover:scale-110 hover:bg-butter-light/70 active:scale-90 disabled:opacity-40"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
