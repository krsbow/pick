'use client';

import { forwardRef } from 'react';
import { MODE_LABELS, formatEventDate, type Mode, type Recipient } from '@/lib/types';

interface Props {
  groupName: string;
  recipient: Recipient;
  mode: Mode;
  budget: string | null;
  eventDate: string | null;
}

/** 360×640 (9:16) Instagram-Story-friendly card exported with html-to-image at 3× → 1080×1920. */
const StoryCard = forwardRef<HTMLDivElement, Props>(function StoryCard({ groupName, recipient, mode, budget, eventDate }, ref) {
  const date = formatEventDate(eventDate);
  const field = MODE_LABELS[mode].field;
  return (
    <div
      ref={ref}
      className="relative flex flex-col items-center overflow-hidden bg-pine font-sans text-cocoa"
      style={{ width: 360, height: 640 }}
    >
      {/* polka dots + snow */}
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage: 'radial-gradient(rgba(253,248,242,.35) 1.5px, transparent 2px)',
          backgroundSize: '22px 22px',
        }}
      />
      {['12% 8%', '82% 12%', '8% 78%', '88% 70%', '50% 94%', '70% 4%'].map((pos, i) => (
        <span
          key={pos}
          className="absolute text-cream/70"
          style={{ left: pos.split(' ')[0], top: pos.split(' ')[1], fontSize: 14 + (i % 3) * 6 }}
        >
          {i % 2 ? '✦' : '❄'}
        </span>
      ))}

      <div className="relative mt-10 flex items-baseline">
        <span className="font-display text-5xl font-black text-cream">pick</span>
        <span className="font-display -rotate-6 text-5xl font-black text-butter">!</span>
      </div>
      <p className="relative mt-1 text-[11px] font-extrabold uppercase tracking-[0.3em] text-cream/70">secret santa · {groupName}</p>

      {/* the paper */}
      <div className="paper-lined relative mt-7 w-[290px] -rotate-2 rounded-md px-6 pb-7 pl-14 pt-9 shadow-[0_20px_40px_-12px_rgba(0,0,0,.45)]">
        <span className="washi washi-berry -left-4 -top-2 -rotate-12" />
        <span className="washi washi-butter -right-5 top-0 rotate-[10deg]" />
        <p className="font-hand text-2xl leading-[36px] text-pine">I picked…</p>
        <p className="break-words font-hand text-[52px] font-bold leading-[56px] text-berry">{recipient.name}</p>
        {field && recipient.details ? (
          <>
            <p className="mt-2 text-xs font-extrabold uppercase tracking-widest text-cocoa/50">{field}</p>
            <p className="line-clamp-5 whitespace-pre-wrap break-words font-hand text-[22px] leading-[36px]">{recipient.details}</p>
          </>
        ) : (
          <p className="font-hand text-[22px] leading-[36px] text-cocoa/70">a little surprise is on its way ♡</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {budget && <span className="rounded-full bg-butter-light px-3 py-1 text-xs font-extrabold">{budget}</span>}
          {date && <span className="rounded-full bg-pine-light px-3 py-1 text-xs font-extrabold text-pine">{date}</span>}
        </div>
      </div>

      <div className="relative mt-auto mb-8 text-center">
        <p className="font-hand text-3xl text-butter">shh… it’s a secret</p>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.3em] text-cream/60">made with pick!</p>
      </div>
    </div>
  );
});

export default StoryCard;
