'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { useRef, useState } from 'react';
import GlassBowl from '@/components/GlassBowl';
import Logo from '@/components/Logo';
import SoundToggle from '@/components/SoundToggle';
import { sfx } from '@/lib/sound';

const INITIAL_DEMO_SLIPS = ['demo-1', 'demo-2', 'demo-3', 'demo-4', 'demo-5', 'demo-6'];
const DEMO_NAMES = ['Sophia', 'Hershey', 'Shane', 'Elizah', 'Shenna', 'Cjay', 'Sam', 'Rhea'];

export default function HomeClient() {
  const [slips, setSlips] = useState<string[]>(INITIAL_DEMO_SLIPS);
  const [lid, setLid] = useState<'open' | 'closed'>('open');
  const [shaking, setShaking] = useState(false);
  const [hint, setHint] = useState('Try clicking a slip, dropping one in, or shaking the bowl!');
  const counterRef = useRef(INITIAL_DEMO_SLIPS.length + 1);

  function dropDemoSlip() {
    if (shaking || slips.length >= 16) return;
    const id = `demo-${counterRef.current++}`;
    setSlips((prev) => [...prev, id]);
    sfx.pop();
    setHint('Plop! Another folded slip fluttered right in');
  }

  function shakeDemo() {
    if (shaking || slips.length < 2) return;
    setLid('closed');
    setShaking(true);
    setHint('Shaking the bowl… tumbling all the paper slips!');
    sfx.thud();
    setTimeout(() => sfx.rattle(1.6), 220);
    setTimeout(() => {
      setShaking(false);
      setLid('open');
      setSlips((prev) => [...prev].sort(() => Math.random() - 0.5));
      sfx.pop();
      sfx.sparkle();
      setHint('All mixed up! Tap any folded slip in the bowl to test a pick');
    }, 1850);
  }

  function pickDemoSlip(index: number) {
    if (shaking) return;
    sfx.paper();
    const who = DEMO_NAMES[Math.floor(Math.random() * DEMO_NAMES.length)];
    setSlips((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length === 0 ? INITIAL_DEMO_SLIPS : next;
    });
    setHint(`Ooh! You grabbed a slip — in a real room you’d unfold it 3× to reveal ${who}!`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col overflow-x-clip px-4 pb-14 pt-5 sm:px-6 sm:pb-16 sm:pt-6">
      {/* top bar */}
      <header className="flex items-center justify-between">
        <Logo size="sm" href={null} />
        <div className="flex items-center gap-2.5">
          <SoundToggle />
        </div>
      </header>

      {/* hero */}
      <section className="mt-8 grid items-center gap-10 lg:grid-cols-12">
        <div className="text-center lg:col-span-6 lg:text-left">

          <div className="mt-5">
            <Logo size="xl" href={null} />
          </div>

          <h1 className="font-display mt-4 text-3xl font-bold leading-tight text-cocoa sm:text-4xl">
            Draw <span className="italic text-berry">names</span> — even miles apart.
          </h1>

          <p className="mt-4 text-base font-semibold leading-relaxed text-cocoa/75 sm:text-lg">
            Share a single room link in your group chat. Friends jot their names on lined paper slips, fold &amp; drop
            them into the bowl together, shake it up, and take turns unfolding their pick!
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <Link href="/create" className="btn-berry px-8 py-3.5 text-lg">
              Start a Bowl
              <span aria-hidden></span>
            </Link>
          </div>
        </div>

        {/* interactive bowl preview */}
        <div className="lg:col-span-6">
          <div className="card dotted relative mx-auto max-w-md pt-7">
            <span className="washi washi-berry -top-3 left-8 -rotate-6" />
            <span className="washi washi-butter -top-2 right-8 rotate-[8deg]" />

            <div className="mb-1 flex items-center justify-center">
              <span className="pill bg-pine-light text-pine">
                {slips.length} folded {slips.length === 1 ? 'slip' : 'slips'} in the bowl
              </span>
            </div>

            <GlassBowl
              slipKeys={slips}
              lid={lid}
              shaking={shaking}
              interactive={!shaking}
              onPick={pickDemoSlip}
              className="max-w-[330px]"
            />

            <motion.p
              key={hint}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-1 min-h-[2.5rem] text-center font-hand text-xl leading-snug text-cocoa/80"
            >
              {hint}
            </motion.p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={dropDemoSlip}
                disabled={shaking || slips.length >= 16}
                className="btn-ghost text-xs"
              >
                + Drop a paper slip
              </button>
              <button
                type="button"
                onClick={shakeDemo}
                disabled={shaking || slips.length < 2}
                className="btn-butter px-4 py-2 text-xs"
              >
                {shaking ? 'Shaking…' : 'Close Lid & Shake!'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* scrapbook steps */}
      <section id="how-it-works" className="mt-16">
        <h2 className="font-display text-center text-2xl font-bold text-pine sm:text-3xl">
          How does it work?
        </h2>

        <div className="mt-7 grid gap-5 sm:grid-cols-3">
          {[
            {
              washi: 'washi-pine',
              step: '01',
              title: 'Write & Fold',
              body: 'Open the link, scribble your details, and watch your paper slip fold & flutter into the glass bowl.',
            },
            {
              washi: 'washi-berry',
              step: '02',
              title: 'Close Lid & Shake',
              body: 'Everyone watches the bowl tumble together in real time.',
            },
            {
              washi: 'washi-butter',
              step: '03',
              title: '3-Tap Unfold & Save',
              body: 'Take turns picking a slip, unfold your crease 3 times, and save a keepsake card.',
            },
          ].map((item, idx) => (
            <div
              key={item.step}
              className="card dotted relative pt-8 text-center"
              style={{ transform: `rotate(${idx === 1 ? '0.8deg' : idx === 0 ? '-1deg' : '1deg'})` }}
            >
              <span className={`washi ${item.washi} -top-3 left-1/2 -translate-x-1/2`} />
              <p className="text-xs font-black uppercase tracking-[0.2em] text-berry/70">Step {item.step}</p>
              <h3 className="font-display mt-1 text-xl font-bold text-pine">{item.title}</h3>
              <p className="mt-2 text-sm font-semibold leading-relaxed text-cocoa/75">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
