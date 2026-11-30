-- A court only needs one scorekeeper. When a court (or a per game override)
-- has nobody in the stats seat or nobody in the clock seat, whichever keeper is
-- there can do both jobs. With two keepers, each keeps to their own duty.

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
        or (
          p_duty in ('stats', 'clock')
          and c.duty in ('stats', 'clock')
          and not exists (select 1 from crew o where o.duty = p_duty)
        )
      )
  )
$$;
