-- One scorekeeper role: every scorekeeper on a game's crew can keep stats and
-- run the clock. The two keepers on a court split the jobs between themselves
-- in the app, and either one can fix the other's mistake. (The stored duty,
-- stats or clock, is kept only as a label.)
create or replace function public.is_game_official(p_game uuid, p_duty public.official_duty default null)
returns boolean
language sql stable security definer set search_path = public
as $$
  with crew as (
    -- the per game override replaces the court crew when it exists
    select go.profile_id, go.duty
    from public.game_officials go
    where go.game_id = p_game
    union all
    select co.profile_id, co.duty
    from public.games g
    join public.court_officials co on co.court_id = g.court_id
    where g.id = p_game
      and not exists (select 1 from public.game_officials x where x.game_id = p_game)
  )
  select exists (
    select 1 from crew c
    where c.profile_id = auth.uid()
      and (
        p_duty is null
        or c.duty = p_duty
        or (p_duty in ('stats', 'clock') and c.duty in ('stats', 'clock'))
      )
  )
$$;
