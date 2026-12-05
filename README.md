# pick! ✨

A cozy, no-login, real-time Exchange Gift / Secret Santa web app built for separated friend groups to do live *bunutan* (paper draw) together via a single shareable link.

## Features
- **No accounts or PINs** — everything runs via a shareable room link and browser `localStorage` sessions.
- **3 Exchange Modes** — *Simple Name Only*, *Name + Wishlist*, or *Name + Hints / Clues*, plus optional budget & gift exchange date.
- **Interactive Fold & Drop** — lined scrapbook paper slips with washi tape fold along 3D creases and flutter into a clear glass bowl live across all connected screens.
- **Guaranteed Derangement Shuffle** — Supabase `SECURITY DEFINER` RPC atomically assigns every participant a valid recipient (nobody ever draws themselves, no matter which slip they click) and shuffles the turn order.
- **Synchronized Lid Close & Bowl Shake** — everyone watches the lid close, slips tumble inside the glass bowl, and the lid pop open together via Supabase Realtime Broadcast.
- **Turn-Based Draw + Floating Reactions** — live turn banner, organizer *Skip Turn*, live floating reaction emojis (`👀 🎄 ✨ 🎁 🤭 ❄️`), and disappearing slips.
- **3-Click 3D Unfold & Story Card Export** — tap 3 times to unfold the paper creases with a confetti reveal, then export a 1080×1920 Instagram-Story-friendly card straight to photos via `html-to-image`.
- **Supabase Free-Tier Optimized** — only 2 tables (`rooms` + `participants`), Realtime Broadcast only (no Postgres Changes load), automatic `supabase.removeChannel()` disconnect right after saving your card, and a `pg_cron` job deleting rooms older than 7 days.

## Setup

1. **Create a Supabase project** at [supabase.com](https://supabase.com).
2. **Run the SQL schema**: open **Supabase Dashboard → SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
3. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from **Supabase Dashboard → Project Settings → API**.
4. **Install & run**:
   ```bash
   npm install
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
