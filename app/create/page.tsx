'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Logo from '@/components/Logo';
import SetupBanner from '@/components/SetupBanner';
import SoundToggle from '@/components/SoundToggle';
import { api } from '@/lib/api';
import { saveSession } from '@/lib/session';
import { sfx } from '@/lib/sound';
import { isSupabaseConfigured } from '@/lib/supabase';
import { MODE_LABELS, type Mode } from '@/lib/types';

const MODES: Mode[] = ['name', 'wishlist', 'hints'];

export default function CreateRoomPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [mode, setMode] = useState<Mode>('wishlist');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give your group a cozy name first');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const { room_id, organizer_token } = await api.createRoom({
        name: trimmed,
        mode,
      });
      saveSession(room_id, { organizerToken: organizer_token });
      sfx.chime();
      router.push(`/room/${room_id}?created=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t create the bowl. Try again?');
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col overflow-x-clip px-4 pb-14 pt-5 sm:px-6 sm:pb-16 sm:pt-6">
      <header className="flex items-center justify-between">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          <SoundToggle />
          <Link href="/" className="btn-ghost text-xs">
            ← Home
          </Link>
        </div>
      </header>

      <div className="mt-8 text-center">
        <h1 className="font-display mt-3 text-3xl font-black text-pine sm:text-4xl">Set up your holiday bowl</h1>
      </div>

      {!isSupabaseConfigured ? (
        <div className="mt-8">
          <SetupBanner />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card dotted relative mt-7 space-y-6 p-6 sm:p-8">
          <span className="washi washi-berry -top-3 left-8 -rotate-6" />
          <span className="washi washi-pine -top-2 right-8 rotate-[7deg]" />

          {/* Group name */}
          <label className="block">
            <span className="text-sm font-extrabold uppercase tracking-wider text-pine">
              Group Name <span className="text-berry">*</span>
            </span>
            <input
              autoFocus
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. GC ka SOHO"
              className="field mt-1.5 text-lg"
            />
          </label>

          {/* Exchange Mode */}
          <div>
            <span className="text-sm font-extrabold uppercase tracking-wider text-pine">Exchange Mode</span>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {MODES.map((m) => {
                const info = MODE_LABELS[m];
                const selected = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      sfx.pop();
                    }}
                    className={`relative rounded-2xl border-2 p-3.5 text-left transition ${
                      selected
                        ? 'border-berry bg-berry-light/50 shadow-sm ring-2 ring-berry/25'
                        : 'border-ginger/80 bg-cream/60 hover:border-pine/50 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-base font-bold text-pine">{info.title}</p>
                      {selected && (
                        <span className="shrink-0 rounded-full bg-berry px-2 py-0.5 text-[10px] font-black uppercase text-white">
                          picked
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold leading-snug text-cocoa/70">{info.blurb}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="rounded-2xl bg-berry-light px-4 py-2.5 text-sm font-bold text-berry-dark">{error}</p>
          )}

          <div className="flex flex-col items-center gap-2 pt-2">
            <button type="submit" disabled={submitting} className="btn-berry w-full py-3.5 text-lg sm:w-auto sm:px-10">
              {submitting ? 'Setting out the glass bowl…' : 'Create Bowl & Get Link'}
            </button>
            <p className="font-hand text-lg text-cocoa/60">
              You’ll also drop your own slip inside on the next screen!
            </p>
          </div>
        </form>
      )}
    </main>
  );
}
