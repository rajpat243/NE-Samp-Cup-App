-- "Team missing" alerts: a ref or scorekeeper tells the admins that a team
-- hasn't shown up at their court, so someone can call them on the mic. Admins
-- get a popup; the official sees when it was announced and closes it once the
-- team arrives.

create table public.missing_team_alerts (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  court_id int references public.courts (id) on delete set null,
  reported_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolution text check (resolution in ('announced', 'arrived', 'dismissed'))
);

-- One open alert per team per game.
create unique index missing_team_alerts_one_open
  on public.missing_team_alerts (game_id, team_id) where resolved_at is null;
create index missing_team_alerts_open on public.missing_team_alerts (created_at) where resolved_at is null;

alter table public.missing_team_alerts enable row level security;
grant select on public.missing_team_alerts to authenticated;

-- Admins see every alert; officials see the alerts for games they work.
create policy missing_team_alerts_read on public.missing_team_alerts
  for select to authenticated
  using (public.is_admin() or public.is_game_official(game_id));

-- No direct writes: everything goes through the functions below.

create or replace function public.report_missing_team(p_game uuid, p_team uuid)
returns public.missing_team_alerts
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  a public.missing_team_alerts;
begin
  if not (public.is_admin() or public.is_game_official(p_game)) then
    raise exception 'Only the officials on this game can report a missing team' using errcode = '42501';
  end if;
  select * into g from public.games where id = p_game;
  if not found then
    raise exception 'Game not found' using errcode = 'P0002';
  end if;
  if g.status = 'final' then
    raise exception 'This game is already final' using errcode = '55000';
  end if;
  if p_team is null or p_team not in (coalesce(g.home_team_id, '00000000-0000-0000-0000-000000000000'::uuid),
                                      coalesce(g.away_team_id, '00000000-0000-0000-0000-000000000000'::uuid)) then
    raise exception 'That team is not in this game' using errcode = '22023';
  end if;

  select * into a from public.missing_team_alerts
    where game_id = p_game and team_id = p_team and resolved_at is null;
  if found then
    return a;
  end if;

  insert into public.missing_team_alerts (game_id, team_id, court_id, reported_by)
    values (p_game, p_team, g.court_id, auth.uid())
    returning * into a;
  perform public._log('team_missing', p_game, jsonb_build_object('team', p_team));
  return a;
end;
$$;

-- Admins mark an alert announced (or dismiss it); the officials on the game
-- can close it when the team arrives.
create or replace function public.resolve_missing_team(p_alert uuid, p_resolution text)
returns public.missing_team_alerts
language plpgsql security definer set search_path = public
as $$
declare
  a public.missing_team_alerts;
begin
  select * into a from public.missing_team_alerts where id = p_alert for update;
  if not found then
    raise exception 'Alert not found' using errcode = 'P0002';
  end if;
  if p_resolution not in ('announced', 'arrived', 'dismissed') then
    raise exception 'Unknown resolution' using errcode = '22023';
  end if;
  if not public.is_admin() then
    if not (p_resolution = 'arrived' and public.is_game_official(a.game_id)) then
      raise exception 'Only admins can do that' using errcode = '42501';
    end if;
  end if;

  -- "Announced" keeps the alert open on the official's screen until the team
  -- arrives; it is recorded by setting resolution without resolved_at.
  if p_resolution = 'announced' then
    update public.missing_team_alerts
      set resolution = 'announced', resolved_by = auth.uid()
      where id = p_alert and resolved_at is null
      returning * into a;
  else
    update public.missing_team_alerts
      set resolution = p_resolution, resolved_at = now(), resolved_by = coalesce(resolved_by, auth.uid())
      where id = p_alert
      returning * into a;
  end if;
  return a;
end;
$$;

revoke execute on function public.report_missing_team(uuid, uuid) from public, anon;
revoke execute on function public.resolve_missing_team(uuid, text) from public, anon;
grant execute on function public.report_missing_team(uuid, uuid) to authenticated;
grant execute on function public.resolve_missing_team(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.missing_team_alerts;
  end if;
end $$;
