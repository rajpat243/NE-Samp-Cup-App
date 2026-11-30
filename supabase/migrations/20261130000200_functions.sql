-- Helpers, triggers and the RPCs scorekeepers and admins call.
-- Officials never write tables directly; every change goes through these
-- SECURITY DEFINER functions, which check the caller first.

-- ---------- helpers ----------

create or replace function public.my_role()
returns public.member_role
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.my_role() = 'admin', false) $$;

-- True when the caller is assigned to the game for the given duty (any duty if null).
-- Per game overrides in game_officials replace the court assignment for that game.
create or replace function public.is_game_official(p_game uuid, p_duty public.official_duty default null)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case
    when exists (select 1 from public.game_officials go where go.game_id = p_game) then
      exists (
        select 1 from public.game_officials go
        where go.game_id = p_game and go.profile_id = auth.uid()
          and (p_duty is null or go.duty = p_duty)
      )
    else
      exists (
        select 1 from public.games g
        join public.court_officials co on co.court_id = g.court_id
        where g.id = p_game and co.profile_id = auth.uid()
          and (p_duty is null or co.duty = p_duty)
      )
  end
$$;

create or replace function public.server_now()
returns timestamptz
language sql stable
as $$ select now() $$;

-- Fouled out (5 personal), or ejected (2 technicals or any flagrant), in this game.
create or replace function public.player_game_status(p_game uuid, p_player uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when count(*) filter (where kind = 'flagrant') > 0
      or count(*) filter (where kind = 'tech') >= 2 then 'ejected'
    when count(*) filter (where kind = 'pf') >= 5 then 'fouled_out'
    else 'ok'
  end
  from public.stat_events
  where game_id = p_game and player_id = p_player and voided_at is null
$$;

create or replace function public._log(p_action text, p_game uuid, p_details jsonb default '{}')
returns void
language sql security definer set search_path = public
as $$ insert into public.activity_log (actor, action, game_id, details) values (auth.uid(), p_action, p_game, p_details) $$;

-- Locks the game row and checks the caller may edit it for a duty.
-- Admins may always edit; officials only their own games and never a final one.
create or replace function public._lock_game_for(p_game uuid, p_duties public.official_duty[])
returns public.games
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  allowed boolean := public.is_admin();
  d public.official_duty;
begin
  select * into g from public.games where id = p_game for update;
  if not found then
    raise exception 'Game not found' using errcode = 'P0002';
  end if;
  if not allowed then
    foreach d in array p_duties loop
      if public.is_game_official(p_game, d) then allowed := true; end if;
    end loop;
  end if;
  if not allowed then
    raise exception 'You are not assigned to this game for that task' using errcode = '42501';
  end if;
  if g.status = 'final' then
    raise exception 'This game is final. Only an admin can reopen it.' using errcode = '55000';
  end if;
  return g;
end;
$$;

create or replace function public._phase_ms(p_status public.game_status)
returns int
language sql immutable
as $$
  select case p_status
    when 'shootaround' then 60000
    when 'half1' then 420000
    when 'halftime' then 120000
    when 'half2' then 420000
    when 'ot_shootaround' then 60000
    when 'overtime' then 120000
    else 0
  end
$$;

create or replace function public._remaining_now(g public.games)
returns int
language sql stable
as $$
  select case
    when g.clock_running and g.clock_anchor is not null then
      greatest(0, g.clock_remaining_ms - (extract(epoch from (now() - g.clock_anchor)) * 1000)::int)
    else g.clock_remaining_ms
  end
$$;

-- ---------- triggers ----------

create or replace function public._touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger games_touch before update on public.games
  for each row execute function public._touch_updated_at();

-- Teams: max 4 players.
create or replace function public._team_size_check()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.team_members where team_id = new.team_id) > 4 then
    raise exception 'A team can have at most 4 players' using errcode = '23514';
  end if;
  return new;
end;
$$;
create constraint trigger team_members_size after insert or update on public.team_members
  for each row execute function public._team_size_check();

-- Score and current period team fouls are always derived from stat events,
-- so the score can never drift from the box score.
create or replace function public._recompute_game(p_game uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.games g set
    home_score = coalesce((select sum(e.value) from public.stat_events e
      where e.game_id = g.id and e.team_id = g.home_team_id and e.kind = 'pts' and e.voided_at is null), 0),
    away_score = coalesce((select sum(e.value) from public.stat_events e
      where e.game_id = g.id and e.team_id = g.away_team_id and e.kind = 'pts' and e.voided_at is null), 0),
    home_team_fouls = (select count(*) from public.stat_events e
      where e.game_id = g.id and e.team_id = g.home_team_id and e.kind = 'pf'
        and e.period = g.period and e.voided_at is null),
    away_team_fouls = (select count(*) from public.stat_events e
      where e.game_id = g.id and e.team_id = g.away_team_id and e.kind = 'pf'
        and e.period = g.period and e.voided_at is null)
  where g.id = p_game
$$;

create or replace function public._stat_events_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public._recompute_game(coalesce(new.game_id, old.game_id));
  return null;
end;
$$;
create trigger stat_events_recompute after insert or update or delete on public.stat_events
  for each row execute function public._stat_events_changed();

-- ---------- clock (clock keeper) ----------

create or replace function public.clock_start(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  if public._phase_ms(g.status) = 0 then
    raise exception 'The clock only runs during shoot around, halves, halftime and overtime' using errcode = '55000';
  end if;
  if not g.clock_running then
    update public.games set clock_running = true, clock_anchor = now() where id = p_game returning * into g;
  end if;
  return g;
end;
$$;

create or replace function public.clock_pause(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  update public.games
    set clock_remaining_ms = public._remaining_now(g), clock_running = false, clock_anchor = null
    where id = p_game returning * into g;
  return g;
end;
$$;

create or replace function public.clock_set(p_game uuid, p_remaining_ms int)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  if p_remaining_ms < 0 or p_remaining_ms > public._phase_ms(g.status) then
    raise exception 'Time must be between 0 and the length of this period' using errcode = '22023';
  end if;
  update public.games
    set clock_remaining_ms = p_remaining_ms,
        clock_anchor = case when clock_running then now() else null end
    where id = p_game returning * into g;
  return g;
end;
$$;

-- Moves to the next phase. Ties after the second half or an overtime go to
-- another overtime (with its own shoot around). Review then needs finalize_game.
create or replace function public.advance_phase(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  nxt public.game_status;
  new_period int;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  if g.home_team_id is null or g.away_team_id is null then
    raise exception 'Both teams must be set before the game starts' using errcode = '55000';
  end if;
  nxt := case g.status
    when 'scheduled' then 'shootaround'
    when 'shootaround' then 'half1'
    when 'half1' then 'halftime'
    when 'halftime' then 'half2'
    when 'half2' then case when g.home_score = g.away_score then 'ot_shootaround' else 'review' end
    when 'ot_shootaround' then 'overtime'
    when 'overtime' then case when g.home_score = g.away_score then 'ot_shootaround' else 'review' end
    else null
  end::public.game_status;
  if nxt is null then
    raise exception 'Use finalize_game to end a game under review' using errcode = '55000';
  end if;
  new_period := case nxt
    when 'half1' then 1
    when 'half2' then 2
    when 'overtime' then greatest(g.period, 2) + 1
    else g.period
  end;
  update public.games set
    status = nxt,
    period = new_period,
    clock_running = false,
    clock_anchor = null,
    clock_remaining_ms = public._phase_ms(nxt),
    home_timeouts_used = case when new_period <> g.period then 0 else home_timeouts_used end,
    away_timeouts_used = case when new_period <> g.period then 0 else away_timeouts_used end
  where id = p_game returning * into g;
  perform public._recompute_game(p_game); -- team fouls are per period
  select * into g from public.games where id = p_game;
  if nxt = 'shootaround' then
    perform public._log('game_started', p_game);
  elsif nxt = 'review' then
    perform public._log('game_ended', p_game, jsonb_build_object('home', g.home_score, 'away', g.away_score));
  end if;
  return g;
end;
$$;

-- One 30 second timeout per team per half and per overtime. Pauses the clock.
create or replace function public.call_timeout(p_game uuid, p_team uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  if g.status not in ('half1', 'half2', 'overtime') then
    raise exception 'Timeouts can only be called during play' using errcode = '55000';
  end if;
  if p_team = g.home_team_id then
    if g.home_timeouts_used >= 1 then
      raise exception 'Home team has no timeouts left this period' using errcode = '55000';
    end if;
    update public.games set home_timeouts_used = home_timeouts_used + 1 where id = p_game;
  elsif p_team = g.away_team_id then
    if g.away_timeouts_used >= 1 then
      raise exception 'Away team has no timeouts left this period' using errcode = '55000';
    end if;
    update public.games set away_timeouts_used = away_timeouts_used + 1 where id = p_game;
  else
    raise exception 'That team is not in this game' using errcode = '22023';
  end if;
  update public.games
    set clock_remaining_ms = public._remaining_now(g), clock_running = false, clock_anchor = null
    where id = p_game returning * into g;
  return g;
end;
$$;

-- ---------- stats (stats keeper) ----------

create or replace function public.record_stat(
  p_game uuid, p_player uuid, p_kind public.stat_kind, p_value int default 1
)
returns public.stat_events
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  team uuid;
  ev public.stat_events;
  before_status text;
  after_status text;
begin
  g := public._lock_game_for(p_game, array['stats']::public.official_duty[]);
  if g.status = 'scheduled' then
    raise exception 'Start the game before recording stats' using errcode = '55000';
  end if;
  select tm.team_id into team from public.team_members tm
    where tm.profile_id = p_player and tm.team_id in (g.home_team_id, g.away_team_id);
  if team is null then
    raise exception 'That player is not on either team in this game' using errcode = '22023';
  end if;
  before_status := public.player_game_status(p_game, p_player);
  if before_status <> 'ok' then
    raise exception 'That player is % and cannot record more stats this game', replace(before_status, '_', ' ')
      using errcode = '55000';
  end if;
  insert into public.stat_events (game_id, player_id, team_id, kind, value, period, created_by)
    values (p_game, p_player, team, p_kind,
            case when p_kind = 'pts' then p_value else 1 end, g.period, auth.uid())
    returning * into ev;
  after_status := public.player_game_status(p_game, p_player);
  if after_status <> 'ok' then
    perform public._log('player_' || after_status, p_game, jsonb_build_object('player', p_player, 'kind', p_kind));
  end if;
  return ev;
end;
$$;

-- Undoes the most recent (non voided) stat entry in the game.
create or replace function public.undo_last_stat(p_game uuid)
returns public.stat_events
language plpgsql security definer set search_path = public
as $$
declare ev public.stat_events;
begin
  perform public._lock_game_for(p_game, array['stats']::public.official_duty[]);
  select * into ev from public.stat_events
    where game_id = p_game and voided_at is null
    order by id desc limit 1 for update;
  if not found then
    raise exception 'Nothing to undo' using errcode = 'P0002';
  end if;
  update public.stat_events set voided_at = now(), voided_by = auth.uid()
    where id = ev.id returning * into ev;
  return ev;
end;
$$;

-- Admin correction of any single entry (e.g. after reopening a game).
create or replace function public.admin_void_stat(p_event bigint)
returns public.stat_events
language plpgsql security definer set search_path = public
as $$
declare ev public.stat_events;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.stat_events set voided_at = now(), voided_by = auth.uid()
    where id = p_event and voided_at is null returning * into ev;
  if not found then
    raise exception 'Stat entry not found or already removed' using errcode = 'P0002';
  end if;
  perform public._log('stat_voided', ev.game_id, jsonb_build_object('event', p_event));
  return ev;
end;
$$;

-- ---------- end of game ----------

create or replace function public.finalize_game(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['stats', 'clock']::public.official_duty[]);
  if g.status <> 'review' then
    raise exception 'Only a game under review can be finalized' using errcode = '55000';
  end if;
  if g.home_score = g.away_score then
    raise exception 'A tied game cannot be final; play overtime' using errcode = '55000';
  end if;
  update public.games set status = 'final', finalized_by = auth.uid(), finalized_at = now(),
    clock_running = false, clock_anchor = null
    where id = p_game returning * into g;
  perform public._log('game_finalized', p_game, jsonb_build_object('home', g.home_score, 'away', g.away_score));
  return g;
end;
$$;

create or replace function public.admin_reopen_game(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.games set status = 'review', finalized_by = null, finalized_at = null
    where id = p_game and status = 'final' returning * into g;
  if not found then
    raise exception 'Game not found or not final' using errcode = 'P0002';
  end if;
  perform public._log('game_reopened', p_game);
  return g;
end;
$$;

-- ---------- members ----------

create or replace function public.set_member_role(p_profile uuid, p_role public.member_role)
returns public.profiles
language plpgsql security definer set search_path = public
as $$
declare p public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change roles' using errcode = '42501';
  end if;
  if p_role <> 'admin'
     and (select role from public.profiles where id = p_profile) = 'admin'
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'Cannot remove the last admin' using errcode = '55000';
  end if;
  update public.profiles set role = p_role where id = p_profile returning * into p;
  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  perform public._log('role_changed', null, jsonb_build_object('profile', p_profile, 'role', p_role));
  return p;
end;
$$;

create or replace function public.set_theme_pref(p_pref text)
returns void
language sql security definer set search_path = public
as $$ update public.profiles set theme_pref = p_pref where id = auth.uid() $$;
