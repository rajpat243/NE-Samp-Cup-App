-- Shared timeout state, so every screen (not just the clock keeper's phone)
-- can show the 30 second timeout countdown from the server's clock.

alter table public.games
  add column timeout_team_id uuid references public.teams (id) on delete set null,
  add column timeout_started_at timestamptz;

-- call_timeout now also records which team called it and when.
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
    set clock_remaining_ms = public._remaining_now(g), clock_running = false, clock_anchor = null,
        timeout_team_id = p_team, timeout_started_at = now()
    where id = p_game returning * into g;
  return g;
end;
$$;

-- "End timeout early" from the clock keeper's console.
create or replace function public.end_timeout(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  update public.games set timeout_team_id = null, timeout_started_at = null
    where id = p_game returning * into g;
  return g;
end;
$$;

revoke execute on function public.end_timeout(uuid) from public, anon;
grant execute on function public.end_timeout(uuid) to authenticated;

-- A timeout is over once the clock restarts or the game moves to another phase.
create or replace function public._clear_timeout()
returns trigger
language plpgsql
as $$
begin
  if new.timeout_started_at is not null
     and ((new.clock_running and not old.clock_running) or new.status <> old.status) then
    new.timeout_team_id := null;
    new.timeout_started_at := null;
  end if;
  return new;
end;
$$;

create trigger games_clear_timeout
  before update on public.games
  for each row execute function public._clear_timeout();
