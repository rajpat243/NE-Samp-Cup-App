-- Permission and game flow tests. Run with scripts/test-db.sh.
-- Each section switches identity with `set role` + request.jwt.claim.sub,
-- the same way Supabase evaluates auth.uid() for a signed in user.
\set ON_ERROR_STOP 1
\set QUIET 1
-- hide result rows; PASS lines come through as notices
\o /dev/null

create schema tests;
grant usage on schema tests to authenticated, anon;

create function tests.expect_fail(p_sql text, p_code text default null)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if p_code is not null and sqlstate <> p_code then
      raise exception 'Expected SQLSTATE % but got % (%) for: %', p_code, sqlstate, sqlerrm, p_sql;
    end if;
    raise notice 'PASS rejected: %', sqlerrm;
    return;
  end;
  raise exception 'Expected failure but it succeeded: %', p_sql;
end $$;

create function tests.eq(p_actual text, p_expected text, p_label text)
returns void language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'FAIL %: expected %, got %', p_label, p_expected, p_actual;
  end if;
  raise notice 'PASS %', p_label;
end $$;

grant execute on all functions in schema tests to authenticated, anon;

-- ---------- seed (as superuser, bypassing RLS like the import script) ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@sampcup.app'),
  ('00000000-0000-0000-0000-0000000000b1', 'stats1@sampcup.app'),
  ('00000000-0000-0000-0000-0000000000b2', 'stats2@sampcup.app'),
  ('00000000-0000-0000-0000-0000000000c1', 'clock1@sampcup.app'),
  ('00000000-0000-0000-0000-000000000001', 'p1@sampcup.app'),
  ('00000000-0000-0000-0000-000000000002', 'p2@sampcup.app'),
  ('00000000-0000-0000-0000-000000000003', 'p3@sampcup.app'),
  ('00000000-0000-0000-0000-000000000004', 'p4@sampcup.app'),
  ('00000000-0000-0000-0000-000000000005', 'p5@sampcup.app'),
  ('00000000-0000-0000-0000-000000000006', 'p6@sampcup.app'),
  ('00000000-0000-0000-0000-000000000007', 'p7@sampcup.app');

insert into public.profiles (id, bkms_id, first_name, last_name, center, role) values
  ('00000000-0000-0000-0000-00000000000a', '100', 'Admin', 'Patel', 'Boston', 'admin'),
  ('00000000-0000-0000-0000-0000000000b1', '201', 'Stats', 'One', 'Boston', 'scorekeeper'),
  ('00000000-0000-0000-0000-0000000000b2', '202', 'Stats', 'Two', 'Boston', 'scorekeeper'),
  ('00000000-0000-0000-0000-0000000000c1', '203', 'Clock', 'One', 'Boston', 'scorekeeper'),
  ('00000000-0000-0000-0000-000000000001', '301', 'Dhruv', 'Patel', 'Hartford', 'player'),
  ('00000000-0000-0000-0000-000000000002', '302', 'Neel', 'Shah', 'Hartford', 'player'),
  ('00000000-0000-0000-0000-000000000003', '303', 'Om', 'Desai', 'Hartford', 'player'),
  ('00000000-0000-0000-0000-000000000004', '304', 'Raj', 'Amin', 'Edison', 'player'),
  ('00000000-0000-0000-0000-000000000005', '305', 'Jay', 'Modi', 'Edison', 'player'),
  ('00000000-0000-0000-0000-000000000006', '306', 'Dev', 'Joshi', 'Edison', 'player'),
  ('00000000-0000-0000-0000-000000000007', '307', 'Ved', 'Rao', 'Lowell', 'player');

insert into public.teams (id, name, center) values
  ('11111111-0000-0000-0000-00000000000a', 'Hartford 1', 'Hartford'),
  ('11111111-0000-0000-0000-00000000000b', 'Edison 1', 'Edison'),
  ('11111111-0000-0000-0000-00000000000c', 'Lowell 1', 'Lowell');

insert into public.team_members (team_id, profile_id) values
  ('11111111-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001'),
  ('11111111-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000002'),
  ('11111111-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003'),
  ('11111111-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000004'),
  ('11111111-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000005'),
  ('11111111-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000006'),
  ('11111111-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000007');

insert into public.courts (name) values ('Court 1'), ('Court 2');
insert into public.court_officials (court_id, profile_id, duty) values
  (1, '00000000-0000-0000-0000-0000000000b1', 'stats'),
  (1, '00000000-0000-0000-0000-0000000000c1', 'clock'),
  (2, '00000000-0000-0000-0000-0000000000b2', 'stats');

insert into public.games (id, court_id, slot_start, round, home_team_id, away_team_id) values
  ('22222222-0000-0000-0000-000000000001', 1, now(), 1,
   '11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000b');
insert into public.games (id, phase, court_id, slot_start, bracket_round, bracket_index, home_team_id, away_team_id) values
  ('22222222-0000-0000-0000-0000000000f1', 'playoff', 2, now(), 1, 0,
   '11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000c');

insert into public.announcements (body, target_roles) values ('Refs meet at court 1', '{referee}');
insert into public.announcements (body) values ('Welcome to Samp Cup');

-- ---------- 1. a player cannot score, change roles, or write tables ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 3)$$, '42501');
select tests.expect_fail($$select public.set_member_role('00000000-0000-0000-0000-000000000001', 'admin')$$, '42501');
select tests.expect_fail($$insert into public.stat_events (game_id, player_id, team_id, kind, value, period)
  values ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'pts', 3, 1)$$, '42501');
update public.games set home_score = 99 where id = '22222222-0000-0000-0000-000000000001';
select tests.eq((select home_score::text from public.games where id = '22222222-0000-0000-0000-000000000001'), '0', 'player direct score update has no effect');
select tests.expect_fail($$select public.advance_phase('22222222-0000-0000-0000-000000000001')$$, '42501');
select tests.eq((select count(*)::text from public.games where phase = 'playoff'), '0', 'player cannot see playoff games before reveal');
select tests.eq((select count(*)::text from public.announcements), '1', 'player only sees announcements meant for them');
select tests.eq((select count(*)::text from public.activity_log), '0', 'player cannot read activity log');
reset role;

-- ---------- 2. a scorekeeper on another court cannot touch the game ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 2)$$, '42501');
reset role;

-- ---------- 3. nothing before tip off ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 2)$$, '55000');
reset role;

-- ---------- 4. clock keeper runs the game ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select tests.eq((select status::text || ':' || period from public.advance_phase('22222222-0000-0000-0000-000000000001')), 'half1:1', 'start game goes straight to the first half');
select tests.eq((select clock_remaining_ms::text from public.games where id = '22222222-0000-0000-0000-000000000001'), '420000', 'first half is 7:00');
select tests.eq((select clock_running::text from public.clock_start('22222222-0000-0000-0000-000000000001')), 'true', 'clock starts');
select tests.eq((select clock_running::text from public.clock_pause('22222222-0000-0000-0000-000000000001')), 'false', 'clock pauses');
select tests.expect_fail($$select public.clock_set('22222222-0000-0000-0000-000000000001', 999999)$$, '22023');
select tests.eq((select clock_remaining_ms::text from public.clock_set('22222222-0000-0000-0000-000000000001', 300000)), '300000', 'clock can be adjusted');
select public.clock_start('22222222-0000-0000-0000-000000000001');
select tests.eq((select (home_timeouts_used::text || ':' || clock_running::text) from public.call_timeout('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a')), '1:false', 'timeout used and clock paused');
select tests.expect_fail($$select public.call_timeout('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a')$$, '55000');
select tests.eq((select (timeout_team_id::text || ':' || (timeout_started_at is not null)::text) from public.games where id = '22222222-0000-0000-0000-000000000001'), '11111111-0000-0000-0000-00000000000a:true', 'timeout team and start time recorded for everyone');
select tests.eq((select home_timeouts_used::text || ':' || (timeout_started_at is null)::text from public.undo_timeout('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a')), '0:true', 'undo gives the timeout back and ends the countdown');
select tests.expect_fail($$select public.undo_timeout('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a')$$, '55000');
select public.call_timeout('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a');
select tests.eq((select (timeout_started_at is null)::text from public.clock_start('22222222-0000-0000-0000-000000000001')), 'true', 'restarting the clock ends the timeout');
select public.clock_pause('22222222-0000-0000-0000-000000000001');
reset role;

-- player cannot end a timeout
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select tests.expect_fail($$select public.end_timeout('22222222-0000-0000-0000-000000000001')$$, '42501');
reset role;

-- ---------- 5. stats keeper records; score follows the points ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 2);
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'reb');
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'pts', 3);
select tests.eq((select home_score || '-' || away_score from public.games where id = '22222222-0000-0000-0000-000000000001'), '2-3', 'score follows player points');
select tests.eq((select kind::text from public.undo_last_stat('22222222-0000-0000-0000-000000000001')), 'pts', 'undo removes the latest entry');
select tests.eq((select home_score || '-' || away_score from public.games where id = '22222222-0000-0000-0000-000000000001'), '2-0', 'undo updates the score');
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 4)$$, '23514');
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'pts', 2)$$, '22023');

-- five personal fouls: fouled out, and team fouls counted
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'pf') from generate_series(1, 5);
select tests.eq((select home_team_fouls::text from public.games where id = '22222222-0000-0000-0000-000000000001'), '5', 'team fouls counted this half');
select tests.eq(public.player_game_status('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'), 'fouled_out', '5th foul fouls the player out');
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'reb')$$, '55000');

-- two technicals eject; techs are not personal or team fouls
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'tech') from generate_series(1, 2);
select tests.eq(public.player_game_status('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003'), 'ejected', 'second technical ejects');
select tests.eq((select home_team_fouls::text from public.games where id = '22222222-0000-0000-0000-000000000001'), '5', 'technicals do not add team fouls');
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'pts', 1)$$, '55000');
reset role;

-- ---------- 6. second half resets fouls and timeouts; a tie forces overtime ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select public.advance_phase('22222222-0000-0000-0000-000000000001'); -- halftime
select tests.eq((select status::text || ':' || period || ':' || home_team_fouls || ':' || home_timeouts_used
  from public.advance_phase('22222222-0000-0000-0000-000000000001')), 'half2:2:0:0', 'second half resets team fouls and timeouts');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'pts', 2);
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select tests.eq((select status::text || ':' || period || ':' || clock_remaining_ms from public.advance_phase('22222222-0000-0000-0000-000000000001')), 'overtime:3:120000', 'tied after regulation goes straight to overtime, period 3, 2:00');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 1);
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select tests.eq((select status::text from public.advance_phase('22222222-0000-0000-0000-000000000001')), 'review', 'winner after overtime goes to review');
reset role;

-- ---------- 7. finalize locks the game ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.eq((select status::text || ' ' || home_score || '-' || away_score from public.finalize_game('22222222-0000-0000-0000-000000000001')), 'final 3-2', 'stats keeper finalizes');
select tests.expect_fail($$select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 2)$$, '55000');
select tests.expect_fail($$select public.undo_last_stat('22222222-0000-0000-0000-000000000001')$$, '55000');
select tests.expect_fail($$select public.admin_reopen_game('22222222-0000-0000-0000-000000000001')$$, '42501');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select tests.expect_fail($$select public.clock_start('22222222-0000-0000-0000-000000000001')$$, '55000');
reset role;

-- ---------- 8. admin reopens, corrects, refinalizes; roles ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tests.eq((select status::text from public.admin_reopen_game('22222222-0000-0000-0000-000000000001')), 'review', 'admin reopens a final game');
select public.record_stat('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'pts', 2);
select tests.eq((select status::text || ' ' || home_score || '-' || away_score from public.finalize_game('22222222-0000-0000-0000-000000000001')), 'final 5-2', 'admin corrects and refinalizes');
select tests.eq((select role::text from public.set_member_role('00000000-0000-0000-0000-000000000005', 'referee')), 'referee', 'admin changes a role');
select tests.expect_fail($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000006'$$, '42501');
select tests.expect_fail($$select public.set_member_role('00000000-0000-0000-0000-00000000000a', 'player')$$, '55000');
select tests.eq((select count(*)::text from public.games where phase = 'playoff'), '1', 'admin sees playoff games before reveal');
select tests.eq((select count(*)::text from public.announcements), '2', 'admin sees all announcements');
select tests.eq((select string_agg(action, ',' order by id) from public.activity_log),
  'game_started,player_fouled_out,player_ejected,game_ended,game_finalized,game_reopened,game_finalized,role_changed',
  'activity log records game and role events');
update public.app_settings set bracket_revealed = true;
reset role;

-- ---------- 9. after the reveal players see the bracket ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select tests.eq((select count(*)::text from public.games where phase = 'playoff'), '1', 'players see playoff games after reveal');
select tests.eq((select count(*)::text from public.announcements), '2', 'new referee sees referee announcement');
select tests.eq((select pts || '/' || reb from public.player_totals where player_id = '00000000-0000-0000-0000-000000000001'), '5/1', 'player totals view');
select tests.expect_fail($$select public.set_member_role('00000000-0000-0000-0000-000000000005', 'admin')$$, '42501');
reset role;

-- ---------- lone scorekeeper covers both seats ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
select tests.eq(public.is_game_official('22222222-0000-0000-0000-0000000000f1', 'clock')::text, 'true', 'lone keeper on a court can run the clock');
select tests.eq(public.is_game_official('22222222-0000-0000-0000-0000000000f1', 'stats')::text, 'true', 'lone keeper keeps the stats seat');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.eq(public.is_game_official('22222222-0000-0000-0000-000000000001', 'clock')::text, 'true', 'any scorekeeper on the crew can run the clock');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select tests.eq(public.is_game_official('22222222-0000-0000-0000-000000000001', 'stats')::text, 'true', 'any scorekeeper on the crew can keep stats');
reset role;

-- ---------- playoff winners move into the next round on their own ----------
insert into public.games (id, phase, bracket_round, bracket_index, home_team_id, away_team_id) values
  ('22222222-0000-0000-0000-0000000000e1', 'playoff', 7, 0, '11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000b'),
  ('22222222-0000-0000-0000-0000000000e2', 'playoff', 7, 1, '11111111-0000-0000-0000-00000000000c', '11111111-0000-0000-0000-00000000000a'),
  ('22222222-0000-0000-0000-0000000000e3', 'playoff', 8, 0, null, null);
update public.games set status = 'final', home_score = 10, away_score = 12 where id = '22222222-0000-0000-0000-0000000000e1';
update public.games set status = 'final', home_score = 9, away_score = 4 where id = '22222222-0000-0000-0000-0000000000e2';
select tests.eq((select home_team_id::text || ' ' || away_team_id::text from public.games where id = '22222222-0000-0000-0000-0000000000e3'),
  '11111111-0000-0000-0000-00000000000b 11111111-0000-0000-0000-00000000000c', 'winners fill the next round game');
update public.games set status = 'review' where id = '22222222-0000-0000-0000-0000000000e1';
update public.games set status = 'final', home_score = 14 where id = '22222222-0000-0000-0000-0000000000e1';
select tests.eq((select home_team_id::text from public.games where id = '22222222-0000-0000-0000-0000000000e3'),
  '11111111-0000-0000-0000-00000000000a', 'a corrected result replaces the advanced team');
update public.games set status = 'half1' where id = '22222222-0000-0000-0000-0000000000e3';
update public.games set status = 'review' where id = '22222222-0000-0000-0000-0000000000e1';
update public.games set status = 'final', home_score = 1 where id = '22222222-0000-0000-0000-0000000000e1';
select tests.eq((select home_team_id::text from public.games where id = '22222222-0000-0000-0000-0000000000e3'),
  '11111111-0000-0000-0000-00000000000a', 'a game already under way is not changed');

-- ---------- team missing alerts (refs and scorekeepers tell the admins) ----------
-- Game f1 is on court 2, worked by stats2 (b2). stats1 (b1) works court 1 only.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select tests.expect_fail($$select public.report_missing_team('22222222-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000c')$$, '42501');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.expect_fail($$select public.report_missing_team('22222222-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000c')$$, '42501');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
select tests.expect_fail($$select public.report_missing_team('22222222-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000b')$$, '22023');
select tests.eq((select team_id::text from public.report_missing_team('22222222-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000c')),
  '11111111-0000-0000-0000-00000000000c', 'an official on the game can report a missing team');
select public.report_missing_team('22222222-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000c');
select tests.eq((select count(*)::text from public.missing_team_alerts where resolved_at is null), '1', 'reporting twice keeps one open alert');
select tests.expect_fail($$select public.resolve_missing_team((select id from public.missing_team_alerts limit 1), 'announced')$$, '42501');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.eq((select count(*)::text from public.missing_team_alerts), '0', 'officials on other games do not see the alert');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tests.eq((select resolution from public.resolve_missing_team((select id from public.missing_team_alerts limit 1), 'announced')),
  'announced', 'an admin marks the alert announced');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
select tests.eq((select (resolved_at is not null)::text || ':' || resolution from public.resolve_missing_team((select id from public.missing_team_alerts limit 1), 'arrived')),
  'true:arrived', 'the official closes it when the team arrives');
reset role;

-- ---------- lunch window: members read it, only admins set it ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update public.app_settings set lunch_start = '2027-01-18T16:30:00Z', lunch_end = '2027-01-18T19:00:00Z';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select tests.eq((select to_char(lunch_end - lunch_start, 'HH24:MI') from public.app_settings), '02:30', 'players can read the lunch window');
update public.app_settings set lunch_start = null;
select tests.eq((select (lunch_start is not null)::text from public.app_settings), 'true', 'players cannot change the lunch window');
reset role;
select tests.expect_fail($$update public.app_settings set lunch_end = lunch_start - interval '1 hour'$$, '23514');

-- ---------- delay court: push a court's remaining games back ----------
insert into public.games (id, court_id, slot_start, round, home_team_id, away_team_id) values
  ('22222222-0000-0000-0000-0000000000d1', 2, '2030-01-01 15:00+00', 9, '11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000b'),
  ('22222222-0000-0000-0000-0000000000d2', 2, '2030-01-01 15:20+00', 9, '11111111-0000-0000-0000-00000000000b', '11111111-0000-0000-0000-00000000000c'),
  ('22222222-0000-0000-0000-0000000000d3', 1, '2030-01-01 15:40+00', 9, '11111111-0000-0000-0000-00000000000c', '11111111-0000-0000-0000-00000000000a');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
select tests.expect_fail($$select public.delay_court('22222222-0000-0000-0000-0000000000d1', 10)$$, '42501');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tests.expect_fail($$select public.delay_court('22222222-0000-0000-0000-0000000000d1', 30)$$, '23P01');
select tests.eq((select slot_start::text from public.games where id = '22222222-0000-0000-0000-0000000000d2'),
  '2030-01-01 15:20:00+00', 'a delay that would double book a team changes nothing');
select tests.expect_fail($$select public.delay_court('22222222-0000-0000-0000-0000000000d1', 0)$$, '22023');
reset role;
update public.games set slot_start = '2030-01-01 17:00+00' where id = '22222222-0000-0000-0000-0000000000d3';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tests.eq(public.delay_court('22222222-0000-0000-0000-0000000000d1', 10)::text, '2', 'admin delays this game and the later one on the court');
select tests.eq((select string_agg(to_char(slot_start at time zone 'UTC', 'HH24:MI'), ',' order by slot_start) from public.games
  where id in ('22222222-0000-0000-0000-0000000000d1', '22222222-0000-0000-0000-0000000000d2', '22222222-0000-0000-0000-0000000000d3')),
  '15:10,15:30,17:00', 'only that court moves, by 10 minutes');
select tests.eq((select count(*)::text from public.activity_log where action = 'court_delayed'), '1', 'the delay is logged');
reset role;
delete from public.games where id in ('22222222-0000-0000-0000-0000000000d1', '22222222-0000-0000-0000-0000000000d2', '22222222-0000-0000-0000-0000000000d3');


-- ---------- smruti bhet checklist (admins only) ----------
select tests.eq((select count(*)::text from public.smruti_bhet where profile_id is not null),
  (select count(*)::text from public.profiles), 'every member has a smruti bhet row');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select tests.eq((select count(*)::text from public.smruti_bhet), '0', 'players cannot see the smruti bhet list');
select tests.expect_fail($$select public.set_smruti_bhet_received((select id from public.smruti_bhet limit 1), true)$$, '42501');
select tests.expect_fail($$insert into public.smruti_bhet (name, center) values ('Sneaky', 'Boston')$$, '42501');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select tests.eq((select count(*)::text from public.smruti_bhet), '0', 'scorekeepers cannot see the smruti bhet list');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tests.eq((select (received_at is not null and received_by = '00000000-0000-0000-0000-00000000000a')::text
  from public.set_smruti_bhet_received((select id from public.smruti_bhet where profile_id = '00000000-0000-0000-0000-000000000001'), true)),
  'true', 'admin checks off a member and is recorded as the giver');
select tests.eq((select (received_at is null and received_by is null)::text
  from public.set_smruti_bhet_received((select id from public.smruti_bhet where profile_id = '00000000-0000-0000-0000-000000000001'), false)),
  'true', 'admin can undo a check off');
insert into public.smruti_bhet (name, center, shirt_size) values ('Volunteer Bhai', 'Boston', 'L');
update public.smruti_bhet set shirt_size = 'XL' where profile_id = '00000000-0000-0000-0000-000000000002';
select tests.eq((select count(*)::text from public.smruti_bhet where name = 'Volunteer Bhai' or shirt_size = 'XL'), '2', 'admin adds a volunteer and sets a shirt size');
select tests.expect_fail($$insert into public.smruti_bhet (name, center) values ('  ', 'Boston')$$, '23514');
reset role;

-- ---------- 10. signed out visitors get nothing ----------
set role anon;
select tests.expect_fail($$select count(*) from public.games$$, '42501');
reset role;

\o
\echo 'ALL DATABASE TESTS PASSED'
