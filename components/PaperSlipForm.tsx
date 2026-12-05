'use client';

import { useAnimate } from 'framer-motion';
import { useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { sfx } from '@/lib/sound';
import { MODE_LABELS, type JoinResult, type Mode } from '@/lib/types';

interface Props {
  mode: Mode;
  groupName: string;
  bowlRef?: RefObject<HTMLDivElement | null>;
  onJoin: (name: string, details: string | null) => Promise<JoinResult>;
  onDropped: (result: JoinResult, name: string) => void;
}

function SlipFace({ groupName, mode, name, details }: { groupName: string; mode: Mode; name: string; details: string }) {
  const cfg = MODE_LABELS[mode];
  return (
    <div className="paper-lined relative h-full w-full rounded-md px-6 pb-6 pl-14 pt-10">
      <span className="washi washi-berry -left-3 -top-2 -rotate-12" />
      <span className="washi washi-pine -right-4 -top-1 rotate-[9deg]" />
      <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-pine/60">my slip for {groupName}</p>
      <p className="mt-2 text-sm font-bold text-cocoa/50">Name / nickname</p>
      <p className="font-hand text-4xl leading-[36px] text-cocoa">{name}</p>
      {cfg.field && (
        <>
          <p className="mt-3 text-sm font-bold text-cocoa/50">{cfg.field}</p>
          <p className="whitespace-pre-wrap break-words font-hand text-2xl leading-[36px] text-cocoa/90">{details || '…'}</p>
        </>
      )}
    </div>
  );
}

export default function PaperSlipForm({ mode, groupName, onJoin, onDropped }: Props) {
  const cfg = MODE_LABELS[mode];
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');
  const [phase, setPhase] = useState<'edit' | 'folding'>('edit');
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(340);
  const formRef = useRef<HTMLFormElement>(null);
  const [scope, animate] = useAnimate<HTMLDivElement>();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) {
      setError('Write your name on the slip first');
      return;
    }
    // Dismiss mobile keyboard immediately so the fold & bowl transition fill the screen
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setError(null);
    const h = formRef.current?.offsetHeight ?? 340;
    const joinPromise = onJoin(n, details.trim() || null);
    joinPromise.catch(() => undefined); // handled below; avoids an unhandled-rejection warning mid-animation
    // Swap the form for the static paper so it can be folded.
    flushSync(() => {
      setHeight(h);
      setPhase('folding');
    });

    try {
      sfx.paper();
      await animate('[data-fold-top]', { rotateX: -180 }, { duration: 0.65, ease: [0.6, 0, 0.3, 1] });
      sfx.paper();
      await animate(scope.current, { scaleX: 0.45 }, { duration: 0.35, ease: 'easeInOut' });
      const result = await joinPromise;

      // Toss the folded slip gently upward right before the screen switches to the glass bowl
      await animate(
        scope.current,
        {
          y: [0, -56],
          rotate: [0, -10],
          scale: [1, 0.45],
          opacity: [1, 0],
        },
        { duration: 0.35, ease: 'easeIn' },
      );
      onDropped(result, n);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not drop your slip. Try again?');
      setPhase('edit');
    }
  }

  if (phase === 'folding') {
    return (
      <div ref={scope} className="relative w-full" style={{ height, perspective: 1100, transformStyle: 'preserve-3d' }}>
        {/* bottom half (stays) */}
        <div className="paper-shadow absolute inset-x-0 bottom-0 overflow-hidden rounded-b-md" style={{ height: height / 2 }}>
          <div className="absolute inset-x-0" style={{ top: -height / 2, height }}>
            <SlipFace groupName={groupName} mode={mode} name={name.trim()} details={details.trim()} />
          </div>
        </div>
        {/* top half (folds down over the bottom) */}
        <div
          data-fold-top
          className="absolute inset-x-0 top-0"
          style={{ height: height / 2, transformOrigin: '50% 100%', transformStyle: 'preserve-3d' }}
        >
          <div className="absolute inset-0 overflow-hidden rounded-t-md" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
            <div className="absolute inset-x-0 top-0" style={{ height }}>
              <SlipFace groupName={groupName} mode={mode} name={name.trim()} details={details.trim()} />
            </div>
          </div>
          <div
            className="paper-back absolute inset-0 flex items-center justify-center rounded-b-md"
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateX(180deg)' }}
          >
            <span className="font-hand text-3xl text-berry/70">♡</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="paper-lined paper-shadow relative rounded-md px-6 pb-6 pl-14 pt-10">
      <span className="washi washi-berry -left-3 -top-2 -rotate-12" />
      <span className="washi washi-pine -right-4 -top-1 rotate-[9deg]" />

      <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-pine/60">my slip for {groupName}</p>

      <label className="mt-2 block">
        <span className="text-sm font-bold text-cocoa/50">Name / nickname</span>
        <input
          autoFocus
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          placeholder="write it here…"
          className="hand-input text-4xl"
        />
      </label>

      {cfg.field && (
        <label className="mt-3 block">
          <span className="text-sm font-bold text-cocoa/50">{cfg.field}</span>
          <textarea
            value={details}
            maxLength={500}
            rows={3}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={cfg.placeholder}
            className="hand-input resize-none text-2xl"
          />
        </label>
      )}

      {error && <p className="mt-2 rounded-xl bg-berry-light px-3 py-2 text-sm font-bold text-berry-dark">{error}</p>}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="font-hand text-xl text-pine/70">fold it, drop it, wait for the magic</span>
        <button type="submit" className="btn-berry">
          Fold &amp; Drop into Bowl
        </button>
      </div>
    </form>
  );
}
