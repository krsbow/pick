-- =============================================================================
--  pick!  —  Supabase schema
--  Run this whole file once in: Supabase Dashboard → SQL Editor → New query
--
--  Design:
--   • Only two tables: rooms + participants.
--   • RLS is ON and there are NO table policies, so the anon key can never read
--     tables directly (secret tokens + recipient assignments stay private).
--   • All reads/writes go through SECURITY DEFINER RPC functions that check the
--     organizer / participant tokens stored in each browser's localStorage.
--   • Live sync (joins, bowl shaking, turns, reactions) uses Realtime BROADCAST
--     only — no Postgres Changes — to keep database load at a minimum.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.rooms (
  id              text primary key,
  name            text not null check (char_length(name) between 1 and 60),
  budget          text check (budget is null or char_length(budget) <= 40),
  event_date      date,
  mode            text not null default 'name' check (mode in ('name', 'wishlist', 'hints')),
  status          text not null default 'lobby' check (status in ('lobby', 'drawing', 'done')),
  organizer_token uuid not null default gen_random_uuid(),
  turn_order      uuid[] not null default '{}',
  current_turn    int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.participants (
  id           uuid primary key default gen_random_uuid(),
  room_id      text not null references public.rooms (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  details      text check (details is null or char_length(details) <= 500), -- wishlist or hints
  token        uuid not null default gen_random_uuid(),
  recipient_id uuid references public.participants (id) on delete set null,
  has_picked   boolean not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists participants_room_id_idx on public.participants (room_id);
create index if not exists rooms_created_at_idx on public.rooms (created_at);

-- Lock the tables down: no direct access with the anon / authenticated keys.
alter table public.rooms enable row level security;
alter table public.participants enable row level security;
revoke all on table public.rooms, public.participants from anon, authenticated;

-- ---------------------------------------------------------------------------
-- get_room_state: public, safe view of a room (no tokens, no assignments)
-- ---------------------------------------------------------------------------
create or replace function public.get_room_state(p_room_id text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_state json;
begin
  select json_build_object(
    'room', json_build_object(
      'id', r.id,
      'name', r.name,
      'budget', r.budget,
      'event_date', r.event_date,
      'mode', r.mode,
      'status', r.status,
      'turn_order', r.turn_order,
      'current_turn', r.current_turn,
      'created_at', r.created_at
    ),
    'participants', coalesce((
      select json_agg(json_build_object('id', p.id, 'name', p.name, 'has_picked', p.has_picked)
                      order by p.created_at)
      from public.participants p
      where p.room_id = r.id
    ), '[]'::json)
  )
  into v_state
  from public.rooms r
  where r.id = p_room_id;

  return v_state; -- null when the room doesn't exist
end;
$$;

-- ---------------------------------------------------------------------------
-- create_room: organizer starts a bowl → returns room id + secret organizer token
-- ---------------------------------------------------------------------------
create or replace function public.create_room(
  p_name text,
  p_budget text default null,
  p_event_date date default null,
  p_mode text default 'name'
)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_alphabet text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_id text;
  v_token uuid;
  v_name text := btrim(coalesce(p_name, ''));
  i int;
begin
  if v_name = '' then raise exception 'Please give your group a name'; end if;
  if char_length(v_name) > 60 then raise exception 'Group name is too long (60 characters max)'; end if;
  if coalesce(p_mode, '') not in ('name', 'wishlist', 'hints') then raise exception 'Unknown exchange mode'; end if;

  -- Free-tier anti-spam caps (protects DB even against direct RPC calls)
  if (select count(*) from public.rooms where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Lots of bowls are being set up right now — please wait a minute and try again';
  end if;
  if (select count(*) from public.rooms) >= 500 then
    -- Tidy up any expired rooms first before rejecting
    delete from public.rooms where created_at < now() - interval '7 days';
    if (select count(*) from public.rooms) >= 500 then
      raise exception 'The table is full right now — please try again later';
    end if;
  end if;

  loop
    v_id := '';
    for i in 1..8 loop
      v_id := v_id || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where id = v_id);
  end loop;

  insert into public.rooms (id, name, budget, event_date, mode)
  values (v_id, v_name, nullif(left(btrim(coalesce(p_budget, '')), 40), ''), p_event_date, p_mode)
  returning organizer_token into v_token;

  return json_build_object('room_id', v_id, 'organizer_token', v_token);
end;
$$;

-- ---------------------------------------------------------------------------
-- join_room: a friend folds their slip and drops it into the bowl
-- ---------------------------------------------------------------------------
create or replace function public.join_room(p_room_id text, p_name text, p_details text default null)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_name text := btrim(coalesce(p_name, ''));
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_id uuid;
  v_token uuid;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'This bowl doesn''t exist (or it was cleaned up)'; end if;
  if v_room.status <> 'lobby' then raise exception 'Too late — the bowl has already been shaken!'; end if;

  if v_name = '' then raise exception 'Please write your name on the slip'; end if;
  if char_length(v_name) > 40 then raise exception 'Name is too long (40 characters max)'; end if;
  if v_room.mode = 'name' then v_details := null; end if;
  if v_details is not null and char_length(v_details) > 500 then
    raise exception 'That note is a bit long (500 characters max)';
  end if;

  if exists (select 1 from public.participants where room_id = p_room_id and lower(name) = lower(v_name)) then
    raise exception 'Someone already dropped a slip named "%". Add an initial!', v_name;
  end if;
  if (select count(*) from public.participants where room_id = p_room_id) >= 60 then
    raise exception 'This bowl is full (60 slips max)';
  end if;

  insert into public.participants (room_id, name, details)
  values (p_room_id, v_name, v_details)
  returning id, token into v_id, v_token;

  update public.rooms set updated_at = now() where id = p_room_id;

  return json_build_object(
    'participant_id', v_id,
    'token', v_token,
    'participant', json_build_object('id', v_id, 'name', v_name, 'has_picked', false)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- remove_participant: take your own slip back, or organizer removes a slip
-- (lobby only). p_token can be the participant's token OR the organizer token.
-- ---------------------------------------------------------------------------
create or replace function public.remove_participant(p_room_id text, p_participant_id uuid, p_token uuid)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.status <> 'lobby' then raise exception 'Slips can only be taken out before the bowl is shaken'; end if;

  delete from public.participants
  where id = p_participant_id
    and room_id = p_room_id
    and (token = p_token or v_room.organizer_token = p_token);

  if not found then raise exception 'You can''t remove that slip'; end if;

  return public.get_room_state(p_room_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- shake_bowl: organizer closes the lid. Runs, atomically:
--   1) Derangement shuffle — participants are put in a random order and each
--      person gives to the next one in the circle (last → first). This is a
--      single random cycle, so NOBODY can ever draw themselves.
--   2) Randomized turn order — an independent shuffle for picking order.
-- Assignments are tied to the PICKER (not the slip), so whichever identical
-- slip a person clicks, they always receive their valid recipient.
-- ---------------------------------------------------------------------------
create or replace function public.shake_bowl(p_room_id text, p_organizer_token uuid)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_ids uuid[];
  v_order uuid[];
  n int;
  i int;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.organizer_token <> p_organizer_token then raise exception 'Only the organizer can shake the bowl'; end if;
  if v_room.status <> 'lobby' then raise exception 'The bowl has already been shaken'; end if;

  select array_agg(id order by random()) into v_ids
  from public.participants where room_id = p_room_id;

  n := coalesce(array_length(v_ids, 1), 0);
  if n < 2 then raise exception 'You need at least 2 slips in the bowl'; end if;

  -- 1) derangement (random cyclic shift)
  for i in 1..n loop
    update public.participants
    set recipient_id = v_ids[(i % n) + 1], has_picked = false
    where id = v_ids[i];
  end loop;

  -- 2) independent random turn order
  select array_agg(id order by random()) into v_order
  from public.participants where room_id = p_room_id;

  update public.rooms
  set status = 'drawing', turn_order = v_order, current_turn = 0, updated_at = now()
  where id = p_room_id;

  return public.get_room_state(p_room_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- my_slip: returns MY recipient (only after I picked). Used after reloads.
-- ---------------------------------------------------------------------------
create or replace function public.my_slip(p_room_id text, p_participant_id uuid, p_token uuid)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me public.participants;
begin
  select * into v_me from public.participants
  where id = p_participant_id and room_id = p_room_id and token = p_token;

  if not found or not v_me.has_picked or v_me.recipient_id is null then
    return null;
  end if;

  return (
    select json_build_object('name', r.name, 'details', r.details)
    from public.participants r where r.id = v_me.recipient_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- pick_slip: the active picker grabs a slip → returns their recipient and
-- advances the turn to the next person who hasn't picked yet.
-- ---------------------------------------------------------------------------
create or replace function public.pick_slip(p_room_id text, p_participant_id uuid, p_token uuid)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_me public.participants;
  v_len int;
  v_next int;
  v_status text;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;

  select * into v_me from public.participants
  where id = p_participant_id and room_id = p_room_id and token = p_token;
  if not found then raise exception 'We couldn''t find your slip on this device'; end if;

  -- Idempotent: picking twice just returns the same slip.
  if v_me.has_picked then
    return json_build_object(
      'recipient', public.my_slip(p_room_id, p_participant_id, p_token),
      'state', public.get_room_state(p_room_id)
    );
  end if;

  if v_room.status <> 'drawing' then raise exception 'The bowl isn''t open for picking'; end if;
  if v_room.turn_order[v_room.current_turn + 1] is distinct from v_me.id then
    raise exception 'Hold on — it''s not your turn yet!';
  end if;

  update public.participants set has_picked = true where id = v_me.id;

  v_len := coalesce(array_length(v_room.turn_order, 1), 0);
  v_next := v_room.current_turn + 1;
  while v_next < v_len and exists (
    select 1 from public.participants where id = v_room.turn_order[v_next + 1] and has_picked
  ) loop
    v_next := v_next + 1;
  end loop;

  v_status := case when v_next >= v_len then 'done' else 'drawing' end;

  update public.rooms
  set current_turn = v_next, status = v_status, updated_at = now()
  where id = p_room_id;

  return json_build_object(
    'recipient', (select json_build_object('name', r.name, 'details', r.details)
                  from public.participants r where r.id = v_me.recipient_id),
    'state', public.get_room_state(p_room_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- skip_turn: organizer moves the current picker to the END of the queue
-- (for friends who stepped away). They can still pick later.
-- ---------------------------------------------------------------------------
create or replace function public.skip_turn(p_room_id text, p_organizer_token uuid)
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_len int;
  v_idx int;
  v_skipped uuid;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if v_room.organizer_token <> p_organizer_token then raise exception 'Only the organizer can skip turns'; end if;
  if v_room.status <> 'drawing' then raise exception 'There is no turn to skip right now'; end if;

  v_len := coalesce(array_length(v_room.turn_order, 1), 0);
  v_idx := v_room.current_turn + 1; -- 1-based index of the current picker
  if v_idx >= v_len then raise exception 'Nobody else is waiting — they''re the last one to pick!'; end if;

  v_skipped := v_room.turn_order[v_idx];

  update public.rooms
  set turn_order = v_room.turn_order[1:v_idx - 1] || v_room.turn_order[v_idx + 1:v_len] || v_skipped,
      updated_at = now()
  where id = p_room_id;

  return public.get_room_state(p_room_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions (only RPCs are exposed to the browser)
-- ---------------------------------------------------------------------------
grant execute on function public.get_room_state(text) to anon, authenticated;
grant execute on function public.create_room(text, text, date, text) to anon, authenticated;
grant execute on function public.join_room(text, text, text) to anon, authenticated;
grant execute on function public.remove_participant(text, uuid, uuid) to anon, authenticated;
grant execute on function public.shake_bowl(text, uuid) to anon, authenticated;
grant execute on function public.my_slip(text, uuid, uuid) to anon, authenticated;
grant execute on function public.pick_slip(text, uuid, uuid) to anon, authenticated;
grant execute on function public.skip_turn(text, uuid) to anon, authenticated;

-- =============================================================================
--  Auto-cleanup: delete rooms older than 7 days (participants cascade).
--  Requires the pg_cron extension. On Supabase you can also enable it from
--  Dashboard → Integrations → Cron. Runs every day at 03:00 UTC.
-- =============================================================================
create extension if not exists pg_cron;

select cron.schedule(
  'pick-delete-old-rooms',
  '0 3 * * *',
  $$ delete from public.rooms where created_at < now() - interval '7 days' $$
);

-- To check / remove the job later:
--   select * from cron.job;
--   select cron.unschedule('pick-delete-old-rooms');
