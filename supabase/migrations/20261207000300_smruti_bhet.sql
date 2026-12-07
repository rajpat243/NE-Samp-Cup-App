-- Smruti bhet: the keepsake handed to every delegate and volunteer. Admins
-- check people off at the table as they collect it, and confirm shirt sizes
-- when the item is a shirt.
--
-- Every member in the app gets a row automatically (existing ones now, new
-- ones through a trigger). Volunteers who aren't in the app are added by an
-- admin with just a name and center (profile_id stays null).

create table public.smruti_bhet (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete cascade,
  name text not null default '',
  center text not null default '',
  shirt_size text,
  received_at timestamptz,
  received_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- A volunteer row needs a name; member rows take theirs from the profile.
  constraint smruti_bhet_needs_person check (profile_id is not null or length(trim(name)) > 0)
);

alter table public.smruti_bhet enable row level security;

create policy smruti_bhet_admin_all on public.smruti_bhet
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.smruti_bhet to authenticated;

insert into public.smruti_bhet (profile_id)
  select id from public.profiles
  on conflict (profile_id) do nothing;

create or replace function public._smruti_bhet_for_new_profile()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.smruti_bhet (profile_id) values (new.id) on conflict (profile_id) do nothing;
  return null;
end;
$$;

revoke execute on function public._smruti_bhet_for_new_profile() from public, anon, authenticated;

create trigger profiles_smruti_bhet
  after insert on public.profiles
  for each row execute function public._smruti_bhet_for_new_profile();

-- Check someone off (or undo it). Records which admin handed it out and when,
-- using the database clock so every device agrees.
create or replace function public.set_smruti_bhet_received(p_id uuid, p_received boolean)
returns public.smruti_bhet
language plpgsql security definer set search_path = public
as $$
declare
  r public.smruti_bhet;
begin
  if not public.is_admin() then
    raise exception 'Only admins can check off the smruti bhet' using errcode = '42501';
  end if;
  update public.smruti_bhet set
    received_at = case when p_received then coalesce(received_at, now()) else null end,
    received_by = case when p_received then coalesce(received_by, auth.uid()) else null end
  where id = p_id
  returning * into r;
  if r.id is null then
    raise exception 'No smruti bhet entry with that id' using errcode = 'P0002';
  end if;
  return r;
end;
$$;

revoke execute on function public.set_smruti_bhet_received(uuid, boolean) from public, anon;
grant execute on function public.set_smruti_bhet_received(uuid, boolean) to authenticated;

-- Live updates, so two admins handing items out at the same table see each
-- other's check offs.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.smruti_bhet;
  end if;
end $$;
