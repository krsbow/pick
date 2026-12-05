'use client';

import confetti from 'canvas-confetti';
import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { sfx } from '@/lib/sound';
import { MODE_LABELS, formatEventDate, type Mode, type Recipient } from '@/lib/types';
import StoryCard from './StoryCard';

const CONFETTI_COLORS = ['#D64550', '#2C5E3B', '#F2C94C', '#E6CCB2', '#FDF8F2'];

const H0 = 108;
const H1 = 108;
const H2 = 212;
const FULL_H = H0 + H1 + H2;

interface Props {
  open: boolean;
  groupName: string;
  recipient: Recipient;
  mode: Mode;
  budget: string | null;
  eventDate: string | null;
  /** Called after the card was saved — parent disconnects from Realtime. */
  onSaved: () => void;
  /** Called when the user is done (closes the modal). */
  onFinish: () => void;
}

const backFaceStyle: React.CSSProperties = {
  backfaceVisibility: 'hidden',
  WebkitBackfaceVisibility: 'hidden',
};

function TopContent({ groupName }: { groupName: string }) {
  return (
    <div className="paper-lined flex h-full w-full flex-col justify-center pl-12 pr-5" style={{ backgroundPosition: '0 0' }}>
      <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.25em] text-pine/65">pick! ✿ {groupName}</p>
      <p className="mt-1 font-hand text-[28px] leading-8 text-pine">a little holiday secret…</p>
    </div>
  );
}

export default function UnfoldReveal(props: Props) {
  const { open, groupName, recipient, mode, budget, eventDate, onSaved, onFinish } = props;
  const [stage, setStage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const field = MODE_LABELS[mode].field;
  const formattedDate = formatEventDate(eventDate);

  useEffect(() => {
    if (open) {
      setStage(0);
      setSaved(false);
      setSaveError(null);
    }
  }, [open]);

  function unfold() {
    if (stage >= 3) return;
    const next = stage + 1;
    setStage(next);
    sfx.paper();
    if (next === 3) {
      window.setTimeout(() => {
        sfx.chime();
        const burst = (opts: confetti.Options) => confetti({ colors: CONFETTI_COLORS, zIndex: 100, ...opts });
        burst({ particleCount: 140, spread: 100, startVelocity: 45, origin: { y: 0.55 } });
        burst({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.7 } });
        burst({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.7 } });
      }, 320);
    }
  }

  async function saveCard() {
    if (!cardRef.current) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { toPng } = await import('html-to-image');
      const opts = { pixelRatio: 3, cacheBust: true, backgroundColor: '#2C5E3B', width: 360, height: 640 };
      await toPng(cardRef.current, opts); // warm-up pass for Safari fonts
      const dataUrl = await toPng(cardRef.current, opts);
      const fileName = `pick-${recipient.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'slip'}.png`;

      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      let shared = false;
      if (isTouch && typeof navigator.canShare === 'function') {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: 'My pick! slip' });
            shared = true;
          } catch (err) {
            if ((err as Error).name === 'AbortError') {
              setSaving(false);
              return;
            }
          }
        }
      }
      if (!shared) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setSaved(true);
      sfx.sparkle();
      onSaved();
    } catch {
      setSaveError('Hmm, couldn’t create the image. Try a screenshot instead');
    } finally {
      setSaving(false);
    }
  }

  // Keep the visible portion visually centered as the paper grows from folded packet → full letter
  const visibleHeight = stage <= 1 ? H0 : stage === 2 ? H0 + H1 : FULL_H;
  const centerY = (FULL_H - visibleHeight) / 2;
  const centerX = stage === 0 ? 78 : 0; // shift right by 1/4 width while folded in half horizontally

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-cream/85 px-4 py-8 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Unfold your slip"
        >
          <motion.p
            key={stage}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="mb-4 text-center font-display text-2xl font-bold text-pine"
          >
            {stage < 3 ? (
              <>
                Tap to unfold <span className="text-berry">({stage + 1}/3)</span>
              </>
            ) : (
              <>Your Secret Santa match!</>
            )}
          </motion.p>

          <motion.div
            initial={{ scale: 0.25, y: 240, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, y: 0, rotate: stage === 0 ? -4 : 0, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 120, damping: 14 }}
            className="relative"
            style={{ width: 'min(312px, 88vw)', height: FULL_H, perspective: 1400 }}
          >
            <motion.button
              type="button"
              onClick={unfold}
              aria-label={stage < 3 ? `Unfold the paper (${stage + 1} of 3)` : 'Your unfolded slip'}
              className={`relative block w-full text-left ${stage < 3 ? 'cursor-pointer' : 'cursor-default'}`}
              style={{
                height: FULL_H,
                transformStyle: 'preserve-3d',
                filter: 'drop-shadow(0 18px 22px rgba(90,60,30,.28))',
              }}
              animate={{ x: centerX, y: centerY }}
              whileTap={stage < 3 ? { scale: 0.97 } : undefined}
              transition={{ type: 'spring', stiffness: 120, damping: 16 }}
            >
              {/* ============ ROW 0: Top strip (splits horizontally via rotateY on click 1) ============ */}
              <div className="relative w-full" style={{ height: H0, transformStyle: 'preserve-3d', transform: 'translateZ(4px)' }}>
                {/* Left stationary half */}
                <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-tl-md">
                  <div className="h-full w-[200%]">
                    <TopContent groupName={groupName} />
                  </div>
                </div>

                {/* Right flap: starts folded over left half (rotateY: -180deg), swings open to 0deg on Click 1 */}
                <motion.div
                  className="absolute inset-y-0 left-1/2 w-1/2"
                  style={{ transformOrigin: '0% 50%', transformStyle: 'preserve-3d' }}
                  initial={false}
                  animate={{ rotateY: stage >= 1 ? 0 : -180 }}
                  transition={{ type: 'spring', stiffness: 115, damping: 16 }}
                >
                  {/* Front (inner right half of top strip) */}
                  <div
                    className="absolute inset-0 overflow-hidden rounded-tr-md"
                    style={{
                      ...backFaceStyle,
                      boxShadow: 'inset 1px 0 0 rgba(120,90,60,0.16), inset 6px 0 8px -6px rgba(0,0,0,0.1)',
                    }}
                  >
                    <div className="absolute inset-y-0 -left-full h-full w-[200%]">
                      <TopContent groupName={groupName} />
                    </div>
                  </div>

                  {/* Back (visible at stage 0 — the cute closed packet face!) */}
                  <div
                    className="paper-back absolute inset-0 flex flex-col items-center justify-center rounded-md border border-ginger/70"
                    style={{ ...backFaceStyle, transform: 'rotateY(180deg) translateZ(1px)' }}
                  >
                    <span className="washi washi-butter -top-3 left-1/2 -translate-x-1/2 rotate-2" />
                    <span className="font-hand text-3xl font-bold text-berry">for you ♡</span>
                    <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-pine/60">
                      tap to open
                    </span>
                  </div>
                </motion.div>
              </div>

              {/* ============ ROW 1: Middle strip (unfolds downward via rotateX on click 2) ============ */}
              {stage >= 1 && (
                <motion.div
                  className="relative w-full"
                  style={{ height: H1, transformOrigin: '50% 0%', transformStyle: 'preserve-3d' }}
                  initial={{ rotateX: 180, z: 2 }}
                  animate={{ rotateX: stage >= 2 ? 0 : 180, z: 2 }}
                  transition={{ type: 'spring', stiffness: 115, damping: 16 }}
                >
                  {/* Front of middle strip */}
                  <div
                    className="paper-lined absolute inset-0 flex flex-col justify-center overflow-hidden pl-12 pr-5"
                    style={{
                      ...backFaceStyle,
                      backgroundPosition: '0 0',
                      boxShadow: 'inset 0 1px 0 rgba(120,90,60,0.18), inset 0 6px 8px -6px rgba(0,0,0,0.1)',
                    }}
                  >
                    <p className="font-hand text-[28px] leading-8 text-cocoa">you’re the Secret Santa for…</p>
                    <p className="mt-1 text-xs font-extrabold uppercase tracking-[0.2em] text-berry/75">
                      {stage === 2 ? 'drumroll please… tap one last time' : 'ta-da!'}
                    </p>
                  </div>

                  {/* Back of middle strip while folded */}
                  <div
                    className="paper-back absolute inset-0 flex items-center justify-center rounded-t-md"
                    style={{ ...backFaceStyle, transform: 'rotateX(180deg) translateZ(1px)' }}
                  >
                    <span className="font-hand text-2xl text-pine/60">almost there… ✦</span>
                  </div>
                </motion.div>
              )}

              {/* ============ ROW 2: Bottom reveal sheet (unfolds downward via rotateX on click 3) ============ */}
              {stage >= 2 && (
                <motion.div
                  className="relative w-full"
                  style={{ height: H2, transformOrigin: '50% 0%', transformStyle: 'preserve-3d' }}
                  initial={{ rotateX: 180, z: 0 }}
                  animate={{ rotateX: stage >= 3 ? 0 : 180, z: 0 }}
                  transition={{ type: 'spring', stiffness: 105, damping: 15 }}
                >
                  {/* Front: THE BIG REVEAL */}
                  <div
                    className="paper-lined absolute inset-0 flex flex-col justify-between overflow-hidden rounded-b-md pb-4 pl-12 pr-5 pt-3"
                    style={{
                      ...backFaceStyle,
                      backgroundPosition: '0 0',
                      boxShadow: 'inset 0 1px 0 rgba(120,90,60,0.18), inset 0 6px 8px -6px rgba(0,0,0,0.1)',
                    }}
                  >
                    <div>
                      <p className="truncate font-hand text-[46px] font-bold leading-[50px] text-berry">
                        {recipient.name}
                      </p>
                      <svg viewBox="0 0 160 10" className="h-2.5 w-36 text-butter" aria-hidden>
                        <path
                          d="M2,6 C20,0 30,10 50,5 S80,0 100,5 S140,9 158,3"
                          stroke="currentColor"
                          strokeWidth="3"
                          fill="none"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    <div className="my-1 overflow-hidden">
                      {field && recipient.details ? (
                        <>
                          <p className="text-[10px] font-extrabold uppercase tracking-widest text-cocoa/55">{field}</p>
                          <p className="line-clamp-3 whitespace-pre-wrap break-words font-hand text-[21px] leading-[25px] text-cocoa">
                            {recipient.details}
                          </p>
                        </>
                      ) : (
                        <p className="font-hand text-[23px] leading-7 text-cocoa/75">
                          {field ? 'no notes — go with your heart ♡' : 'pick something lovely for them ♡'}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {budget && <span className="pill bg-butter-light px-2.5 py-0.5 text-[11px]">{budget}</span>}
                        {formattedDate && (
                          <span className="pill bg-pine-light px-2.5 py-0.5 text-[11px] text-pine">{formattedDate}</span>
                        )}
                      </div>
                      <span className="font-hand text-lg text-cocoa/65">shh…</span>
                    </div>
                  </div>

                  {/* Back of reveal sheet while folded */}
                  <div
                    className="paper-back absolute inset-0 flex items-center justify-center"
                    style={{ ...backFaceStyle, transform: 'rotateX(180deg) translateZ(1px)' }}
                  >
                    <span className="font-hand text-2xl text-berry/70">one more tap!</span>
                  </div>
                </motion.div>
              )}
            </motion.button>
          </motion.div>

          <AnimatePresence>
            {stage === 3 && (
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.45 }}
                className="mt-6 flex w-full max-w-sm flex-col items-center gap-3"
              >
                <button type="button" onClick={saveCard} disabled={saving} className="btn-berry w-full">
                  {saving ? 'Wrapping it up…' : saved ? '✓ Saved! Save again' : 'Save Card to Photos'}
                </button>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button type="button" onClick={onFinish} className="btn-ghost">
                    {saved ? 'All done' : 'Done for now'}
                  </button>
                  <Link href="/create" className="btn-pine px-5 py-2 text-sm">
                    Start a New Bowl
                  </Link>
                </div>
                {saveError && <p className="text-center text-sm font-bold text-berry-dark">{saveError}</p>}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Off-screen 9:16 Story Card used for crisp PNG export */}
          <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0">
            <StoryCard
              ref={cardRef}
              groupName={groupName}
              recipient={recipient}
              mode={mode}
              budget={budget}
              eventDate={eventDate}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
