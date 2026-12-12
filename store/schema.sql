-- Chess coach tables inside the spesa Supabase project (ref btvqqtewuefuipeoqlou).
-- Wall: every table allows the browser (anon role) only when the request carries a device key
-- whose sha256 is in chess_keys. chess_keys itself has no policy, so it can never be read from outside.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.chess_keys (hash text primary key);

create table if not exists public.chess_attempts (
  id bigserial primary key,
  puzzle_id text not null,
  source text not null check (source in ('own', 'bank')),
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
  last_at timestamptz not null default now()
);

create table if not exists public.chess_profile (
  id integer primary key default 1 check (id = 1),
  rating double precision not null default 1500,
  rd double precision not null default 500,
  vol double precision not null default 0.09,
  started date not null default current_date
);

create or replace function public.chess_key_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chess_keys
    where hash = encode(extensions.digest(
      coalesce(current_setting('request.headers', true)::json ->> 'x-chess-key', ''), 'sha256'), 'hex'))
$$;

alter table public.chess_keys enable row level security;
alter table public.chess_attempts enable row level security;
alter table public.chess_cards enable row level security;
alter table public.chess_profile enable row level security;

create policy chess_attempts_key on public.chess_attempts for all to anon
  using (public.chess_key_ok()) with check (public.chess_key_ok());
create policy chess_cards_key on public.chess_cards for all to anon
  using (public.chess_key_ok()) with check (public.chess_key_ok());
create policy chess_profile_key on public.chess_profile for all to anon
  using (public.chess_key_ok()) with check (public.chess_key_ok());

grant select, insert, update on public.chess_attempts, public.chess_cards, public.chess_profile to anon;
grant usage, select on sequence public.chess_attempts_id_seq to anon;
grant execute on function public.chess_key_ok() to anon;
