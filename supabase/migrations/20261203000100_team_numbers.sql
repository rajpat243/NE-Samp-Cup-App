-- Team number: the organizers' stable ID for a team (1..N). The import matches
-- teams by number, so names can change without creating duplicates.
alter table public.teams add column team_number int;

-- Number any existing teams in the order they were created.
with numbered as (
  select id, row_number() over (order by created_at, name) as n from public.teams
)
update public.teams t set team_number = numbered.n from numbered where numbered.id = t.id;

alter table public.teams
  add constraint teams_team_number_positive check (team_number > 0),
  add constraint teams_team_number_unique unique (team_number);
