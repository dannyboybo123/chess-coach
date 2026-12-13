-- Chess coach tables inside the spesa Supabase project (ref btvqqtewuefuipeoqlou).
-- Open access (Daniel, 12 Dec 2026: "I want it open, I don't mind"): the page reads and writes the chess tables
-- with the public key, no device key and no sign-in. Only the chess_* tables are open; spesa's own data is untouched.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.chess_attempts (
  id bigserial primary key,
  puzzle_id text not null,
  source text not null check (source in ('own', 'bank', 'opening', 'win', 'endgame')),
  uci text not null,
  ok boolean not null,
  ms integer not null,
  step integer not null default 0,
  tags text[] not null default '{}',
  at timestamptz not null default now()
);

create table if not exists public.chess_cards (
  puzzle_id text primary key,
  step integer not null,
  due date not null,
  last_at timestamptz not null default now(),
  first_day date                        -- the day he first saw it: keeps the day's list the same on every open
);

create table if not exists public.chess_profile (
  id integer primary key default 1 check (id = 1),
  rating double precision not null default 1500,
  rd double precision not null default 500,
  vol double precision not null default 0.09,
  started date not null default current_date
);

alter table public.chess_attempts enable row level security;
alter table public.chess_cards enable row level security;
alter table public.chess_profile enable row level security;

create policy chess_attempts_open on public.chess_attempts for all to anon using (true) with check (true);
create policy chess_cards_open on public.chess_cards for all to anon using (true) with check (true);
create policy chess_profile_open on public.chess_profile for all to anon using (true) with check (true);

grant select, insert, update on public.chess_attempts, public.chess_cards, public.chess_profile to anon;
grant usage, select on sequence public.chess_attempts_id_seq to anon;

-- 13 Dec 2026: the day's practice time, shared by phone, PC and spesa (counts only time spent practising)
create table if not exists public.chess_days (
  day date primary key,
  ms integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.chess_days enable row level security;
create policy chess_days_open on public.chess_days for all to anon using (true) with check (true);
grant select, insert, update on public.chess_days to anon;
