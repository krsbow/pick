'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GlassBowl from '@/components/GlassBowl';
import Logo from '@/components/Logo';
import PaperSlipForm from '@/components/PaperSlipForm';
import ParticipantTags from '@/components/ParticipantTags';
import {
  createFloatingReaction,
  FloatingReactionsOverlay,
  ReactionBar,
  type FloatingReaction,
} from '@/components/ReactionBar';
import SetupBanner from '@/components/SetupBanner';
import SoundToggle from '@/components/SoundToggle';
import UnfoldReveal from '@/components/UnfoldReveal';
import { api } from '@/lib/api';
import { clearParticipant, loadSession, saveSession, type RoomSession } from '@/lib/session';
import { sfx } from '@/lib/sound';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { MODE_LABELS, type JoinResult, type Participant, type RoomState } from '@/lib/types';

type ShakePhase = 'idle' | 'closing' | 'shaking' | 'opening';

function makeSlots(count: number, seed = 'draw'): string[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => `${seed}-${i}`);
}

function reconcileSlots(current: string[], expectedCount: number, removeKey?: string): string[] {
  let next = removeKey ? current.filter((k) => k !== removeKey) : [...current];
  if (next.length > expectedCount) {
    next = next.slice(0, expectedCount);
  } else if (next.length < expectedCount) {
    let idx = next.length;
    const set = new Set(next);
    while (next.length < expectedCount) {
      const candidate = `draw-${idx++}`;
      if (!set.has(candidate)) {
        set.add(candidate);
        next.push(candidate);
      }
    }
  }
  return next;
}

export default function RoomClient({ roomId }: { roomId: string }) {
  const searchParams = useSearchParams();
  const justCreated = searchParams.get('created') === '1';

  const [state, setState] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [session, setSession] = useState<RoomSession>({});
  const [copied, setCopied] = useState(false);
  const [shakePhase, setShakePhase] = useState<ShakePhase>('idle');
  const [drawSlots, setDrawSlots] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [liveStatus, setLiveStatus] = useState<'connecting' | 'live' | 'disconnected'>('connecting');
  const [peekingBowl, setPeekingBowl] = useState(false);

  const bowlRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const shakeTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const dropTimerRef = useRef<number | null>(null);
  const removingIdsRef = useRef<Set<string>>(new Set());
  const shakingLockRef = useRef(false);
  const disconnectedBySaveRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const spawnReaction = useCallback((emoji: string, id?: string) => {
    const item = createFloatingReaction(emoji, id);
    setReactions((prev) => [...prev.slice(-28), item]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== item.id));
    }, 2700);
  }, []);

  const clearShakeTimers = useCallback(() => {
    shakeTimersRef.current.forEach((t) => window.clearTimeout(t));
    shakeTimersRef.current = [];
  }, []);

  /** Frees the Supabase Free-tier Realtime connection slot immediately. */
  const disconnectRealtime = useCallback(() => {
    const ch = channelRef.current;
    channelRef.current = null;
    if (ch && isSupabaseConfigured) {
      void getSupabase().removeChannel(ch);
    }
    setLiveStatus('disconnected');
  }, []);

  const runShakeSequence = useCallback(
    (nextState: RoomState) => {
      if (shakingLockRef.current) return;
      shakingLockRef.current = true;
      clearShakeTimers();

      setShakePhase('closing');
      sfx.thud();

      const t1 = window.setTimeout(() => {
        setShakePhase('shaking');
        sfx.rattle(2.0);
      }, 420);

      const t2 = window.setTimeout(() => {
        setShakePhase('opening');
        setState(nextState);
        const remaining = nextState.participants.filter((p) => !p.has_picked).length;
        setDrawSlots(makeSlots(remaining, 'draw'));
        sfx.pop();
        sfx.sparkle();
      }, 2450);

      const t3 = window.setTimeout(() => {
        setShakePhase('idle');
        shakingLockRef.current = false;
      }, 2950);

      shakeTimersRef.current = [t1, t2, t3];
    },
    [clearShakeTimers],
  );

  const broadcast = useCallback(async (event: string, payload: Record<string, unknown>) => {
    if (!isSupabaseConfigured) return;
    const ch = channelRef.current;
    if (ch) {
      await ch.send({ type: 'broadcast', event, payload });
    }
  }, []);

  const connectRealtime = useCallback(() => {
    if (!isSupabaseConfigured) return;
    if (channelRef.current) return;

    setLiveStatus('connecting');
    const supabase = getSupabase();
    const channel = supabase.channel(`room:${roomId}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'slip_dropped' }, ({ payload }) => {
        const p = payload?.participant as Participant | undefined;
        if (!p) return;
        sfx.pop();
        setState((prev) => {
          if (!prev) return prev;
          if (prev.participants.some((x) => x.id === p.id)) return prev;
          return { ...prev, participants: [...prev.participants, p] };
        });
        showToast(`✉️ ${p.name} dropped their slip into the bowl!`);
      })
      .on('broadcast', { event: 'state_update' }, ({ payload }) => {
        const next = payload?.state as RoomState | undefined;
        const removedSlotKey = payload?.removedSlotKey as string | undefined;
        const note = payload?.note as string | undefined;
        if (!next) return;

        if (removedSlotKey) sfx.paper();
        setState(next);
        if (next.room.status === 'drawing') {
          const remaining = next.participants.filter((p) => !p.has_picked).length;
          setDrawSlots((cur) => reconcileSlots(cur, remaining, removedSlotKey));
        } else if (next.room.status === 'done') {
          setDrawSlots([]);
        }
        if (note) showToast(note);
      })
      .on('broadcast', { event: 'shake_bowl' }, ({ payload }) => {
        const next = payload?.state as RoomState | undefined;
        if (next) runShakeSequence(next);
      })
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        const emoji = payload?.emoji as string | undefined;
        const id = payload?.id as string | undefined;
        if (emoji) spawnReaction(emoji, id);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setLiveStatus('live');
        else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') setLiveStatus('disconnected');
      });

    channelRef.current = channel;
  }, [roomId, runShakeSequence, showToast, spawnReaction]);

  const fetchAndSync = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    try {
      const fresh = await api.getRoomState(roomId);
      if (!fresh) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setNotFound(false);
      setState(fresh);

      if (fresh.room.status === 'drawing') {
        const remaining = fresh.participants.filter((p) => !p.has_picked).length;
        setDrawSlots((cur) => reconcileSlots(cur, remaining));
      } else if (fresh.room.status === 'done') {
        setDrawSlots([]);
      }

      const stored = loadSession(roomId);
      if (stored.participantId) {
        const me = fresh.participants.find((p) => p.id === stored.participantId);
        if (!me) {
          setSession(clearParticipant(roomId));
        } else if (me.has_picked && !stored.recipient && stored.participantToken) {
          const rec = await api.mySlip(roomId, stored.participantId, stored.participantToken);
          if (rec) {
            setSession(saveSession(roomId, { recipient: rec }));
          } else {
            setSession(stored);
          }
        } else {
          setSession(stored);
        }
      } else {
        setSession(stored);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t load this bowl.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  // Initial load + Realtime subscription
  useEffect(() => {
    setSession(loadSession(roomId));
    void fetchAndSync();
    if (isSupabaseConfigured) connectRealtime();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !disconnectedBySaveRef.current) {
        void fetchAndSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearShakeTimers();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (dropTimerRef.current) window.clearTimeout(dropTimerRef.current);
      disconnectRealtime();
    };
  }, [roomId, fetchAndSync, connectRealtime, clearShakeTimers, disconnectRealtime]);

  // Derived room info
  const room = state?.room ?? null;
  const participants = state?.participants ?? [];
  const isOrganizer = Boolean(session.organizerToken);

  const me = useMemo(
    () => (session.participantId ? participants.find((p) => p.id === session.participantId) ?? null : null),
    [participants, session.participantId],
  );

  const activePickerId = useMemo(() => {
    if (!room || room.status !== 'drawing') return undefined;
    return room.turn_order[room.current_turn];
  }, [room]);

  const activePicker = useMemo(
    () => (activePickerId ? participants.find((p) => p.id === activePickerId) ?? null : null),
    [participants, activePickerId],
  );

  const isMyTurn = Boolean(room?.status === 'drawing' && me && !me.has_picked && activePickerId === me.id && shakePhase === 'idle');
  const unpickedCount = useMemo(() => participants.filter((p) => !p.has_picked).length, [participants]);

  // Determine which slip keys to display in the bowl
  const bowlSlipKeys = useMemo(() => {
    if (!room) return [];
    if (room.status === 'lobby' || shakePhase === 'closing' || shakePhase === 'shaking') {
      return participants.map((p) => p.id);
    }
    if (room.status === 'drawing') {
      return drawSlots;
    }
    return [];
  }, [room, participants, shakePhase, drawSlots]);

  const bowlLid: 'open' | 'closed' = shakePhase === 'closing' || shakePhase === 'shaking' ? 'closed' : 'open';
  const bowlShaking = shakePhase === 'shaking';

  // Actions
  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/room/${roomId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    sfx.sparkle();
    window.setTimeout(() => setCopied(false), 2200);
  }

  async function handleJoin(name: string, details: string | null): Promise<JoinResult> {
    return api.joinRoom(roomId, name, details);
  }

  function handleDropped(result: JoinResult, name: string) {
    const updated = saveSession(roomId, {
      participantId: result.participant_id,
      participantToken: result.token,
      myName: name,
    });
    // Switch the screen immediately to focus on the glass bowl at the top of the viewport
    setSession(updated);
    setPeekingBowl(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Brief beat so the bowl transitions onto screen first, then watch your folded slip drop right in!
    if (dropTimerRef.current) window.clearTimeout(dropTimerRef.current);
    dropTimerRef.current = window.setTimeout(() => {
      setState((prev) => {
        if (!prev) return prev;
        if (prev.participants.some((p) => p.id === result.participant.id)) return prev;
        return { ...prev, participants: [...prev.participants, result.participant] };
      });
      sfx.pop();
      void broadcast('slip_dropped', { participant: result.participant });
    }, 340);
  }

  async function handleRemoveParticipant(target: Participant) {
    if (removingIdsRef.current.has(target.id)) return;
    const token =
      target.id === session.participantId && session.participantToken
        ? session.participantToken
        : session.organizerToken;
    if (!token) return;
    removingIdsRef.current.add(target.id);
    try {
      const next = await api.removeParticipant(roomId, target.id, token);
      setState(next);
      if (target.id === session.participantId) {
        setSession(clearParticipant(roomId));
        setPeekingBowl(false);
      }
      sfx.paper();
      void broadcast('state_update', { state: next, note: `${target.name}'s slip was taken out.` });
    } catch {
      // Silently resync if the slip was already removed (e.g. double tap or stale state)
      if (target.id === session.participantId) {
        setSession(clearParticipant(roomId));
        setPeekingBowl(false);
      }
      void fetchAndSync();
    } finally {
      removingIdsRef.current.delete(target.id);
    }
  }

  async function handleShakeBowl() {
    if (!session.organizerToken || shakingLockRef.current) return;
    try {
      const next = await api.shakeBowl(roomId, session.organizerToken);
      void broadcast('shake_bowl', { state: next });
      runShakeSequence(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t shake the bowl');
    }
  }

  async function handlePickSlip(slotIndex: number) {
    if (!isMyTurn || picking || !session.participantId || !session.participantToken) return;
    const pickedKey = drawSlots[slotIndex];
    setPicking(true);
    try {
      const { recipient, state: nextState } = await api.pickSlip(roomId, session.participantId, session.participantToken);
      sfx.paper();

      const remaining = nextState.participants.filter((p) => !p.has_picked).length;
      setDrawSlots((cur) => reconcileSlots(cur, remaining, pickedKey));
      setState(nextState);

      const updated = saveSession(roomId, { recipient });
      setSession(updated);

      void broadcast('state_update', {
        state: nextState,
        removedSlotKey: pickedKey,
        note: `🎁 ${me?.name ?? 'Someone'} grabbed a slip!`,
      });

      // Slight pause so the user sees their slip pop out of the bowl before zooming in
      window.setTimeout(() => {
        setRevealOpen(true);
        setPicking(false);
      }, 360);
    } catch (err) {
      setPicking(false);
      showToast(err instanceof Error ? err.message : 'Hold on — couldn’t grab that slip');
      void fetchAndSync();
    }
  }

  async function handleSkipTurn() {
    if (!session.organizerToken || skipping) return;
    setSkipping(true);
    try {
      const skippedName = activePicker?.name ?? 'That friend';
      const next = await api.skipTurn(roomId, session.organizerToken);
      setState(next);
      sfx.pop();
      const note = `⏭ ${skippedName} was moved to the back of the line.`;
      showToast(note);
      if (channelRef.current) {
        void broadcast('state_update', { state: next, note });
      } else if (isSupabaseConfigured) {
        // Organizer had already disconnected after saving; briefly send broadcast then removeChannel.
        const supabase = getSupabase();
        const tmp = supabase.channel(`room:${roomId}`, { config: { broadcast: { self: false } } });
        tmp.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void tmp.send({ type: 'broadcast', event: 'state_update', payload: { state: next, note } }).finally(() => {
              void supabase.removeChannel(tmp);
            });
          }
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Couldn’t skip turn');
    } finally {
      setSkipping(false);
    }
  }

  function handleSendReaction(emoji: string) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    spawnReaction(emoji, id);
    void broadcast('reaction', { id, emoji });
  }

  /** Free-tier optimization: disconnect from Realtime as soon as the user unfolds & saves their card. */
  function handleCardSaved() {
    disconnectedBySaveRef.current = true;
    disconnectRealtime();
    showToast('Card saved! Live connection tucked away to keep the bowl snappy ✨');
  }

  function handleFinishReveal() {
    setRevealOpen(false);
    if (room?.status === 'done') {
      disconnectedBySaveRef.current = true;
      disconnectRealtime();
    }
  }

  function handleRejoinLive() {
    disconnectedBySaveRef.current = false;
    connectRealtime();
    void fetchAndSync();
  }

  // ---------- Render states ----------
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center px-4 py-12">
        <Logo size="md" />
        <div className="mt-6 w-full">
          <SetupBanner />
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
        <Logo size="md" />
        <p className="animate-pulse font-hand text-3xl text-pine">Setting out the glass bowl…</p>
      </main>
    );
  }

  if (notFound || !room) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 text-center">
        <Logo size="md" />
        <div className="card dotted mt-7 p-8">
          <p className="text-4xl" aria-hidden>
            🫧
          </p>
          <h1 className="font-display mt-3 text-2xl font-bold text-pine">This bowl isn’t on the table anymore</h1>
          <p className="mt-2 text-sm font-semibold text-cocoa/75">
            The link might have a typo, or this room was tidied up after 7 days.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/create" className="btn-berry">
              Start a new Bowl
            </Link>
            <Link href="/" className="btn-ghost">
              Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const modeInfo = MODE_LABELS[room.mode];
  const slipWord = participants.length === 1 ? 'slip' : 'slips';

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col overflow-x-clip px-4 pb-12 pt-3.5 sm:px-6 sm:pb-16 sm:pt-5">
      <FloatingReactionsOverlay items={reactions} />

      {/* Top navigation & room header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Logo size="sm" />
          <div className="h-6 w-px shrink-0 bg-ginger" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-bold leading-tight text-pine sm:text-xl">{room.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-cocoa/65 sm:text-xs">
              <span>{modeInfo.title}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SoundToggle />
        </div>
      </header>

      {/* Error banner */}
      {error && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-berry-light px-4 py-3 text-sm font-bold text-berry-dark">
          <span>{error}</span>
          <button type="button" onClick={() => void fetchAndSync()} className="underline">
            Retry
          </button>
        </div>
      )}

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="pointer-events-none fixed inset-x-4 top-4 z-40 flex justify-center"
          >
            <div className="rounded-full border-2 border-butter bg-cream px-4 py-2 text-center text-xs font-extrabold text-cocoa shadow-lg sm:px-5 sm:text-sm">
              {toast}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Organizer invite card on fresh creation */}
      {justCreated && room.status === 'lobby' && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="card dotted mt-3.5 flex flex-col items-stretch justify-between gap-2.5 bg-butter-light/70 px-4 py-3 sm:mt-4 sm:flex-row sm:items-center sm:px-5 sm:py-3.5"
        >
          <div className="text-center sm:text-left">
            <p className="font-display text-sm font-bold text-pine sm:text-base">Your bowl is ready! Invite the group:</p>
            <p className="mt-0.5 text-xs font-semibold text-cocoa/70">
              Paste this single link into your group chat. Don’t forget to drop your own slip too!
            </p>
          </div>
          <button type="button" onClick={handleCopyLink} className="btn-pine w-full shrink-0 px-4 py-2 text-sm sm:w-auto">
            {copied ? '✓ Link Copied!' : 'Copy Room Link'}
          </button>
        </motion.div>
      )}

      {/* ==================== LIVE TURN / STATUS BANNER ==================== */}
      {(shakePhase !== 'idle' || room.status === 'drawing' || room.status === 'done') && (
        <section className="mt-4 flex flex-col items-center sm:mt-6">
          {shakePhase !== 'idle' ? (
            <motion.div
              key="shaking-banner"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-full max-w-lg rounded-3xl border-2 border-butter bg-butter-light px-5 py-3 text-center shadow-md sm:w-auto sm:px-6"
            >
              <p className="font-display text-lg font-black text-pine sm:text-2xl">
                {shakePhase === 'closing' && 'Closing the glass lid…'}
                {shakePhase === 'shaking' && 'Shaking the bowl! Mixing everyone’s slips…'}
                {shakePhase === 'opening' && 'Pop! Lid’s open — get ready to pick!'}
              </p>
            </motion.div>
          ) : room.status === 'drawing' ? (
            <motion.div
              key={activePickerId ?? 'drawing'}
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`flex w-full max-w-xl flex-wrap items-center justify-center gap-2.5 rounded-3xl border-2 px-5 py-3 text-center shadow-md sm:w-auto sm:gap-3 sm:px-6 sm:py-3.5 ${
                isMyTurn
                  ? 'border-berry bg-berry text-white'
                  : 'border-butter bg-butter-light/95 text-cocoa'
              }`}
            >
              <p className="font-display text-lg font-black sm:text-2xl">
                {isMyTurn
                  ? `It’s your turn, ${me?.name}! Tap any folded slip in the bowl!`
                  : `It’s ${activePicker?.name ?? 'someone'}’s turn to pick!`}
              </p>
              {isOrganizer && unpickedCount > 1 && (
                <button
                  type="button"
                  onClick={handleSkipTurn}
                  disabled={skipping}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                    isMyTurn
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : 'bg-white text-pine shadow-sm hover:bg-pine hover:text-cream'
                  }`}
                  title="Move the current picker to the back of the line"
                >
                  {skipping ? 'Skipping…' : 'Skip Turn'}
                </button>
              )}
            </motion.div>
          ) : room.status === 'done' ? (
            <div className="rounded-3xl border-2 border-pine/30 bg-pine-light/90 px-6 py-3 text-center shadow-sm">
              <p className="font-display text-lg font-black text-pine sm:text-2xl">
                Everyone has picked!
              </p>
            </div>
          ) : null}
        </section>
      )}

      {/* ==================== MAIN TABLE AREA ==================== */}
      {room.status === 'lobby' && shakePhase === 'idle' ? (
        <section className="mt-4 flex flex-col items-center">
          <AnimatePresence mode="wait">
            {!session.participantId && !peekingBowl ? (
              /* ---------- Step 1: Focused Paper Slip Screen (no scrolling needed on mobile) ---------- */
              <motion.div
                key="lobby-slip"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: -12 }}
                transition={{ duration: 0.22 }}
                className="w-full max-w-lg"
              >
                <PaperSlipForm
                  mode={room.mode}
                  groupName={room.name}
                  bowlRef={bowlRef}
                  onJoin={handleJoin}
                  onDropped={handleDropped}
                />
              </motion.div>
            ) : (
              /* ---------- Step 2: Focused Glass Bowl Screen (entry drops right into view!) ---------- */
              <motion.div
                key="lobby-bowl"
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="flex w-full max-w-md flex-col items-center sm:max-w-xl"
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="pill dotted bg-white text-xs text-pine shadow-sm sm:text-sm">
                    {participants.length} folded {slipWord} in the bowl
                  </span>

                  {session.participantId ? (
                    <span className="pill bg-pine-light text-xs text-pine sm:text-sm">
                      You’re in, {me?.name ?? session.myName}!
                      {me && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveParticipant(me)}
                          className="ml-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-extrabold text-berry transition hover:bg-berry hover:text-white"
                        >
                          Take back
                        </button>
                      )}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPeekingBowl(false)}
                      className="pill bg-berry text-xs text-white shadow-sm transition hover:scale-105 sm:text-sm"
                    >
                      Write &amp; drop my slip
                    </button>
                  )}
                </div>

                <div ref={bowlRef} className="mt-1 w-full">
                  <GlassBowl
                    slipKeys={bowlSlipKeys}
                    lid={bowlLid}
                    shaking={bowlShaking}
                    className="max-w-[265px] sm:max-w-[360px]"
                  />
                </div>

                {/* Organizer Shake Action right below the bowl */}
                {isOrganizer && (
                  <div className="card dotted mt-2.5 flex w-full flex-col items-center gap-2 bg-pine-light/60 p-4 text-center sm:mt-3 sm:max-w-md sm:gap-2.5">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-pine">Organizer Controls</p>
                    <button
                      type="button"
                      onClick={handleShakeBowl}
                      disabled={participants.length < 2}
                      className="btn-butter w-full py-2.5 text-base sm:w-auto sm:px-8 sm:py-3 sm:text-lg"
                    >
                      Close Lid &amp; Shake Bowl!
                    </button>
                    {participants.length < 2 && (
                      <p className="text-xs font-bold text-cocoa/70">
                        Drop at least {2 - participants.length} more {2 - participants.length === 1 ? 'slip' : 'slips'} before shaking.
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-4 w-full sm:mt-5">
                  <p className="mb-2 text-center text-[11px] font-extrabold uppercase tracking-[0.2em] text-cocoa/50 sm:text-xs">
                    Around the table
                  </p>
                  <ParticipantTags
                    participants={participants}
                    status={room.status}
                    myId={me?.id}
                    isOrganizer={isOrganizer}
                    onRemove={handleRemoveParticipant}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      ) : (
        /* ==================== DRAWING / SHAKING / DONE CENTER STAGE ==================== */
        <section className="mt-4 flex flex-col items-center">
          <div className="mb-1 flex flex-wrap items-center justify-center gap-2">
            <span className="pill dotted bg-white text-pine shadow-sm">
              {room.status === 'done'
                ? 'All slips drawn!'
                : `${bowlSlipKeys.length} ${bowlSlipKeys.length === 1 ? 'slip' : 'slips'} left in the bowl`}
            </span>
          </div>

          <div ref={bowlRef} className="w-full">
            <GlassBowl
              slipKeys={bowlSlipKeys}
              lid={bowlLid}
              shaking={bowlShaking}
              interactive={isMyTurn && !picking}
              glow={isMyTurn}
              onPick={handlePickSlip}
              className="max-w-[285px] sm:max-w-[380px]"
            />
          </div>

          {/* Prompt or Reaction Bar */}
          {room.status === 'drawing' && shakePhase === 'idle' && (
            <div className="mt-2.5 flex flex-col items-center gap-2.5 px-2 text-center sm:mt-3 sm:gap-3">
              {isMyTurn ? (
                <p className="animate-bob font-hand text-2xl text-berry sm:text-3xl">
                  {picking ? 'Grabbing your slip…' : 'Tap any folded slip in the bowl!'}
                </p>
              ) : (
                <>
                  <p className="font-hand text-xl text-cocoa/75 sm:text-2xl">
                    {me?.has_picked
                      ? 'You’ve already picked! Send cheers while friends draw:'
                      : me
                        ? 'Hang tight — send floating cheers while you wait!'
                        : 'Watching live from the sidelines — send a cheer!'}
                  </p>
                  <ReactionBar onReact={handleSendReaction} disabled={liveStatus === 'disconnected'} />
                </>
              )}
            </div>
          )}

          {/* Done celebration card */}
          {room.status === 'done' && (
            <div className="card dotted mt-4 max-w-md p-6 text-center">
              <p className="font-hand text-3xl text-pine">Happy gifting, {room.name}! 🎁</p>
              <p className="mt-1 text-sm font-semibold text-cocoa/75">
                {session.recipient
                  ? 'Need your keepsake card again? Tap below to reopen and save it to your gallery.'
                  : 'Every slip has been drawn from the bowl!'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                {session.recipient && (
                  <button type="button" onClick={() => setRevealOpen(true)} className="btn-berry">
                    💌 Reopen My Slip
                  </button>
                )}
                <Link href="/create" className="btn-ghost">
                  Start another bowl
                </Link>
              </div>
            </div>
          )}

          {/* Around the table tags */}
          <div className="mt-8 w-full max-w-2xl">
            <p className="mb-2.5 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-cocoa/50">
              Picking order &amp; friends
            </p>
            <ParticipantTags
              participants={
                room.turn_order.length
                  ? (room.turn_order
                      .map((id) => participants.find((p) => p.id === id))
                      .filter(Boolean) as Participant[])
                  : participants
              }
              status={room.status}
              myId={me?.id}
              activePickerId={activePickerId}
              isOrganizer={isOrganizer}
            />
          </div>
        </section>
      )}

      {/* 3-Click Interactive Unfold Modal + Story Card Export */}
      {session.recipient && (
        <UnfoldReveal
          open={revealOpen}
          groupName={room.name}
          recipient={session.recipient}
          mode={room.mode}
          onSaved={handleCardSaved}
          onFinish={handleFinishReveal}
        />
      )}
    </main>
  );
}
