-- Row level security. Signed in members read; admins write; officials write
-- only through the SECURITY DEFINER functions in the previous migration.

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.courts enable row level security;
alter table public.court_officials enable row level security;
alter table public.games enable row level security;
alter table public.game_officials enable row level security;
alter table public.stat_events enable row level security;
alter table public.announcements enable row level security;
alter table public.content enable row level security;
alter table public.app_settings enable row level security;
alter table public.activity_log enable row level security;

-- Playoff games stay hidden from non admins until the bracket reveal.
create or replace function public.can_see_game(p_game uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.games g
      where g.id = p_game
        and (g.phase = 'regular'
             or (select bracket_revealed from public.app_settings)
             or public.is_game_official(g.id))
    )
$$;

-- Read policies
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy teams_read on public.teams for select to authenticated using (true);
create policy team_members_read on public.team_members for select to authenticated using (true);
create policy courts_read on public.courts for select to authenticated using (true);
create policy court_officials_read on public.court_officials for select to authenticated using (true);
create policy game_officials_read on public.game_officials for select to authenticated using (true);
create policy games_read on public.games for select to authenticated using (public.can_see_game(id));
create policy stat_events_read on public.stat_events for select to authenticated using (public.can_see_game(game_id));
create policy content_read on public.content for select to authenticated using (true);
create policy app_settings_read on public.app_settings for select to authenticated using (true);
create policy announcements_read on public.announcements for select to authenticated using (
  public.is_admin()
  or (
    (cardinality(target_roles) = 0 or public.my_role() = any (target_roles))
    and (cardinality(target_centers) = 0
         or (select center from public.profiles where id = auth.uid()) = any (target_centers))
  )
);
create policy activity_log_read on public.activity_log for select to authenticated using (public.is_admin());

-- Admin write policies (everything except activity_log, which only functions write)
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'teams', 'team_members', 'courts', 'court_officials', 'games',
    'game_officials', 'stat_events', 'announcements', 'content', 'app_settings'
  ] loop
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t || '_admin_write', t
    );
  end loop;
end $$;

-- Role changes only through set_member_role (which logs them), even for admins
-- editing profiles directly. Inside that SECURITY DEFINER function current_user
-- is the owner, so the guard only bites on direct table updates by members.
create or replace function public._guard_role_change()
returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and current_user = 'authenticated' then
    raise exception 'Use set_member_role to change roles' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profiles_guard_role before update on public.profiles
  for each row execute function public._guard_role_change();

-- Privileges. RLS does the filtering; anon gets nothing.
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.activity_log from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- internal helpers are not part of the API
revoke execute on function public._log(text, uuid, jsonb) from authenticated;
revoke execute on function public._lock_game_for(uuid, public.official_duty[]) from authenticated;
revoke execute on function public._recompute_game(uuid) from authenticated;

-- Live updates for scoreboards, box scores and announcements
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.games, public.stat_events, public.announcements;
  end if;
end $$;
