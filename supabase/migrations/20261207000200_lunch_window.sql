-- Lunch is served in a rolling window. Admins set it, and the Home page's
-- Food Menu tab suggests each team a time to eat inside it. Members can
-- already read app_settings and only admins can write it (see rls.sql).
alter table public.app_settings
  add column lunch_start timestamptz,
  add column lunch_end timestamptz,
  add constraint app_settings_lunch_window check (lunch_start is null or lunch_end is null or lunch_end > lunch_start);
