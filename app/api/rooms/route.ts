import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const VALID_MODES = new Set(['name', 'wishlist', 'hints']);

export async function POST(request: Request) {
  const ip = getClientIp(request.headers);
  // Allow up to 6 new bowls per IP every 10 minutes
  const limit = checkRateLimit('create-room', ip, 6, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Slow down a little — you’ve created several bowls recently. Try again in a couple minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } },
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 500 });
  }

  let body: { name?: unknown; budget?: unknown; eventDate?: unknown; mode?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const budget = typeof body.budget === 'string' ? body.budget.trim().slice(0, 40) : '';
  const eventDate = typeof body.eventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.eventDate) ? body.eventDate : null;
  const mode = typeof body.mode === 'string' && VALID_MODES.has(body.mode) ? body.mode : 'name';

  if (!name) {
    return NextResponse.json({ error: 'Please give your group a name.' }, { status: 400 });
  }
  if (name.length > 60) {
    return NextResponse.json({ error: 'Group name is too long (60 characters max).' }, { status: 400 });
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await supabase.rpc('create_room', {
    p_name: name,
    p_budget: budget || null,
    p_event_date: eventDate,
    p_mode: mode,
  });

  if (error) {
    return NextResponse.json({ error: error.message || 'Could not create room.' }, { status: 400 });
  }

  return NextResponse.json(data);
}
