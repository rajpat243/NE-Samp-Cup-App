-- NE Samp Cup 2027: core schema
-- Phase values mirror src/lib/tournament/clock.ts.

create extension if not exists pgcrypto;

create type public.member_role as enum ('player', 'scorekeeper', 'referee', 'admin');
create type public.official_duty as enum ('ref', 'stats', 'clock');
create type public.game_phase as enum ('regular', 'playoff');
create type public.game_status as enum (
  'scheduled', 'shootaround', 'half1', 'halftime', 'half2',
  'ot_shootaround', 'overtime', 'review', 'final'
);
create type public.stat_kind as enum ('pts', 'reb', 'stl', 'blk', 'pf', 'tech', 'flagrant');

-- Members (one row per BKMS ID). Created by the import script with the service role.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  bkms_id text not null unique,
  first_name text not null,
  last_name text not null,
  center text not null default '',
  role public.member_role not null default 'player',
  theme_pref text not null default 'system' check (theme_pref in ('light', 'dark', 'system')),
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  center text not null default '',
  created_at timestamptz not null default now()
);

-- A player belongs to at most one team; teams have 3 players plus an optional 4th.
create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  primary key (team_id, profile_id)
);

create table public.courts (
  id int generated always as identity primary key,
  name text not null unique
);

-- Officials stay on one court for the whole day: 2 refs, 1 stats keeper, 1 clock keeper.
create table public.court_officials (
  court_id int not null references public.courts (id) on delete cascade,
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  duty public.official_duty not null,
  primary key (court_id, profile_id)
);
create unique index court_officials_one_keeper_per_duty
  on public.court_officials (court_id, duty) where duty <> 'ref';

create table public.games (
  id uuid primary key default gen_random_uuid(),
  phase public.game_phase not null default 'regular',
  round int,
  court_id int references public.courts (id) on delete set null,
  slot_start timestamptz,
  home_team_id uuid references public.teams (id) on delete restrict,
  away_team_id uuid references public.teams (id) on delete restrict,
  status public.game_status not null default 'scheduled',
  -- 0 before tip, 1 and 2 are halves, 3+ are overtimes
  period int not null default 0,
  home_score int not null default 0,
  away_score int not null default 0,
  clock_running boolean not null default false,
  clock_anchor timestamptz,
  clock_remaining_ms int not null default 0,
  -- current period only; reset when the period changes
  home_timeouts_used int not null default 0,
  away_timeouts_used int not null default 0,
  home_team_fouls int not null default 0,
  away_team_fouls int not null default 0,
  -- playoff bracket position (round 1 = first round)
  bracket_round int,
  bracket_index int,
  finalized_by uuid references public.profiles (id),
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (home_team_id is null or away_team_id is null or home_team_id <> away_team_id),
  check (phase = 'regular' or (bracket_round is not null and bracket_index is not null))
);
create index games_court_slot on public.games (court_id, slot_start);
create unique index games_bracket_position on public.games (bracket_round, bracket_index) where phase = 'playoff';

-- Per game override of the court officials (e.g. a sub for one game).
create table public.game_officials (
  game_id uuid not null references public.games (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  duty public.official_duty not null,
  primary key (game_id, profile_id)
);

create table public.stat_events (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete restrict,
  team_id uuid not null references public.teams (id) on delete restrict,
  kind public.stat_kind not null,
  value int not null default 1,
  period int not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  check ((kind = 'pts' and value between 1 and 3) or (kind <> 'pts' and value = 1))
);
create index stat_events_game on public.stat_events (game_id, id);
create index stat_events_player on public.stat_events (player_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null,
  -- empty arrays mean "everyone"
  target_roles public.member_role[] not null default '{}',
  target_centers text[] not null default '{}',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Admin edited pages such as 'event_schedule' and 'food_menu'.
create table public.content (
  key text primary key,
  body text not null default '',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- Single row of tournament wide switches.
create table public.app_settings (
  id boolean primary key default true check (id),
  bracket_revealed boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true);

create table public.activity_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id),
  action text not null,
  game_id uuid references public.games (id) on delete set null,
  details jsonb not null default '{}',
  at timestamptz not null default now()
);
create index activity_log_at on public.activity_log (at desc);

-- Box score and leaderboard helpers. security_invoker keeps RLS in force.
create view public.player_game_stats with (security_invoker = true) as
select
  game_id, player_id, team_id,
  coalesce(sum(value) filter (where kind = 'pts'), 0)::int as pts,
  count(*) filter (where kind = 'reb')::int as reb,
  count(*) filter (where kind = 'stl')::int as stl,
  count(*) filter (where kind = 'blk')::int as blk,
  count(*) filter (where kind = 'pf')::int as pf,
  count(*) filter (where kind = 'tech')::int as tech,
  count(*) filter (where kind = 'flagrant')::int as flagrant
from public.stat_events
where voided_at is null
group by game_id, player_id, team_id;

create view public.player_totals with (security_invoker = true) as
select
  player_id, team_id,
  count(distinct game_id)::int as games,
  sum(pts)::int as pts, sum(reb)::int as reb, sum(stl)::int as stl,
  sum(blk)::int as blk, sum(pf)::int as pf
from public.player_game_stats
group by player_id, team_id;
