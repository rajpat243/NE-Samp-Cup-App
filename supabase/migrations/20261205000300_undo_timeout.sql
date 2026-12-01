-- Undo a timeout called by mistake: gives the team its timeout back and ends
-- the timeout countdown if it is still showing. The clock stays paused so the
-- keeper can restart it when play resumes.
create or replace function public.undo_timeout(p_game uuid, p_team uuid)
returns public.games
language plpgsql security definer set search_path = public
as $$
declare g public.games;
begin
  g := public._lock_game_for(p_game, array['clock']::public.official_duty[]);
  if p_team = g.home_team_id then
    if g.home_timeouts_used < 1 then
      raise exception 'Home team has no timeout to undo this period' using errcode = '55000';
    end if;
    update public.games set home_timeouts_used = home_timeouts_used - 1 where id = p_game;
  elsif p_team = g.away_team_id then
    if g.away_timeouts_used < 1 then
      raise exception 'Away team has no timeout to undo this period' using errcode = '55000';
    end if;
    update public.games set away_timeouts_used = away_timeouts_used - 1 where id = p_game;
  else
    raise exception 'That team is not in this game' using errcode = '22023';
  end if;
  update public.games
    set timeout_team_id = case when timeout_team_id = p_team then null else timeout_team_id end,
        timeout_started_at = case when timeout_team_id = p_team then null else timeout_started_at end
    where id = p_game returning * into g;
  return g;
end;
$$;

revoke execute on function public.undo_timeout(uuid, uuid) from public, anon;
grant execute on function public.undo_timeout(uuid, uuid) to authenticated;
