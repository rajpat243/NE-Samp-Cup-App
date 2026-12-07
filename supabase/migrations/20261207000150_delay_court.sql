-- Delay a court: push one game and every later game on the same court that
-- hasn't started yet back by N minutes, in one step. Used when a court falls
-- behind the schedule. Admins only.
--
-- Refuses (and changes nothing) when a moved game would start within 20
-- minutes of another game for the same team that isn't being moved, so a
-- delay can't double book a team. Games that have started are left alone.

create or replace function public.delay_court(p_game uuid, p_minutes int)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  g public.games;
  moved int;
  clash record;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delay a court' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 240 then
    raise exception 'Delay must be between 1 and 240 minutes' using errcode = '22023';
  end if;

  select * into g from public.games where id = p_game for update;
  if not found then
    raise exception 'Game not found' using errcode = 'P0002';
  end if;
  if g.court_id is null or g.slot_start is null then
    raise exception 'This game has no court or start time yet' using errcode = '55000';
  end if;
  if g.status <> 'scheduled' then
    raise exception 'This game has already started' using errcode = '55000';
  end if;

  create temp table _delay on commit drop as
    select id, home_team_id, away_team_id, slot_start + make_interval(mins => p_minutes) as new_start
    from public.games
    where court_id = g.court_id and status = 'scheduled' and slot_start is not null and slot_start >= g.slot_start;

  select d.new_start, o.id as other_id, coalesce(t.name, 'A team') as team_name
    into clash
    from _delay d
    join public.games o
      on o.id not in (select id from _delay)
     and o.status <> 'final'
     and o.slot_start is not null
     and abs(extract(epoch from (o.slot_start - d.new_start))) < 20 * 60
     and (o.home_team_id in (d.home_team_id, d.away_team_id) or o.away_team_id in (d.home_team_id, d.away_team_id))
    left join public.teams t
      on t.id = case when o.home_team_id in (d.home_team_id, d.away_team_id) then o.home_team_id else o.away_team_id end
    limit 1;
  if found then
    raise exception '% would have two games within 20 minutes. Move that game first.', clash.team_name using errcode = '23P01';
  end if;

  update public.games x set slot_start = d.new_start from _delay d where x.id = d.id;
  get diagnostics moved = row_count;
  perform public._log('court_delayed', p_game, jsonb_build_object('court_id', g.court_id, 'minutes', p_minutes, 'games', moved));
  return moved;
end;
$$;

revoke execute on function public.delay_court(uuid, int) from public, anon;
grant execute on function public.delay_court(uuid, int) to authenticated;
