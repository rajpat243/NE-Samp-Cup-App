-- Games start straight into the 1st half: no pregame shoot around.
-- (The shoot around before each overtime stays.)
create or replace function public.advance_phase(p_game uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  nxt public.game_status;
  new_period int;
  was_scheduled boolean;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  was_scheduled := g.status = 'scheduled';
  if g.home_team_id is null or g.away_team_id is null then
    raise exception 'Both teams must be set before the game starts' using errcode = '55000';
  end if;
  nxt := case g.status
    when 'scheduled' then 'half1'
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
  if nxt = 'shootaround' or (nxt = 'half1' and was_scheduled) then
    perform public._log('game_started', p_game);
  elsif nxt = 'review' then
    perform public._log('game_ended', p_game, jsonb_build_object('home', g.home_score, 'away', g.away_score));
  end if;
  return g;
end;
$$;
