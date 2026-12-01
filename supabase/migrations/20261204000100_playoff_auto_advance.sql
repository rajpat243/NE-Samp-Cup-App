-- When a playoff game is finalized, its winner moves straight into the next
-- round's game, so admins don't have to press "Advance bracket" every time.
-- Feeder 2i goes to the home slot of game i in the next round, feeder 2i+1 to
-- the away slot (the same layout the admin bracket tools use). A next round
-- game that has already started is left alone; the admin bracket page reports
-- that as a conflict.

create or replace function public._advance_playoff_winner()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  winner uuid;
begin
  if new.home_team_id is null or new.away_team_id is null or new.home_score = new.away_score then
    return null;
  end if;
  winner := case when new.home_score > new.away_score then new.home_team_id else new.away_team_id end;

  if new.bracket_index % 2 = 0 then
    update public.games set home_team_id = winner
      where phase = 'playoff' and bracket_round = new.bracket_round + 1 and bracket_index = new.bracket_index / 2
        and status = 'scheduled' and home_team_id is distinct from winner;
  else
    update public.games set away_team_id = winner
      where phase = 'playoff' and bracket_round = new.bracket_round + 1 and bracket_index = new.bracket_index / 2
        and status = 'scheduled' and away_team_id is distinct from winner;
  end if;
  return null;
end;
$$;

revoke execute on function public._advance_playoff_winner() from public, anon, authenticated;

create trigger games_advance_playoff_winner
  after update of status, home_score, away_score on public.games
  for each row
  when (new.phase = 'playoff' and new.status = 'final'
        and (old.status is distinct from new.status
             or old.home_score is distinct from new.home_score
             or old.away_score is distinct from new.away_score))
  execute function public._advance_playoff_winner();
