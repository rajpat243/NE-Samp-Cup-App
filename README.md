# NE Samp Cup App

Web app for the NE Samp Cup regional basketball tournament. Next.js (App Router), TypeScript, Tailwind. Deployed on Vercel.

## Local dev

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Workflow

1. Branch off `main` (`git checkout -b feature/whatever`). Push to your branch as often as you like; no approval needed.
2. Every push to a branch gets a Vercel preview URL (posted on the PR).
3. Open a PR into `main`. It needs **1 approval** and a passing **CI** check (lint, typecheck, build) before it can merge.
4. Merging to `main` deploys to production on Vercel automatically.

Direct pushes and force pushes to `main` are blocked.

## Database

Schema lives in `supabase/migrations/` (timestamped SQL files). Never edit a migration that has already merged; add a new file instead.

- `scripts/test-db.sh` runs the migrations and permission tests against a throwaway local Postgres. CI runs it on every PR.
- When a migration merges to `main`, the **Database migrations** workflow applies it to the production Supabase database. PRs that touch migrations get a dry run.
- The workflow needs the repository secret `SUPABASE_DB_URL`: the **Session pooler** connection string from Supabase (Connect button on the project), with the password filled in.

## Signing in

Everyone signs in with their **BKMS ID** and a password. Behind the scenes Supabase Auth stores each member as `<bkms id>@members.sampcup.com`; members never see or use that address, and no email is ever sent to it.

- Players share one password. Admins, scorekeepers and referees each have their own.
- `src/proxy.ts` refreshes the session on every request, sends signed out visitors to `/login`, and only lets the right roles into `/admin`, `/scorekeeper` and `/referee`.
- Roles live in `profiles.role`. After the first import, only an admin can change a role (in the app, through `set_member_role`).

## Importing members and teams

Run these on your own computer after registration closes. The spreadsheets contain personal data: keep them in `data/` (ignored by git) and never commit them.

1. Get the Supabase keys (needs the Vercel CLI, logged in, project linked):

   ```bash
   vercel env pull .env.local
   ```

2. Members. Columns: `bkms_id, first_name, last_name, center, role, password`. `role` is optional (defaults to `player`). Staff must have a password; players can leave it blank and get the shared player password. See `scripts/templates/members-template.csv`.

   ```bash
   PLAYER_PASSWORD='choose-a-shared-password' npm run import:members -- data/members.xlsx --dry-run
   ```

   ```bash
   PLAYER_PASSWORD='choose-a-shared-password' npm run import:members -- data/members.xlsx
   ```

   Running it again is safe: existing members get their name, center and role updated, and passwords are left alone. Add `--reset-passwords` to set everyone's password again from the file and `PLAYER_PASSWORD`.

3. Teams. Columns: `team_name, center, player1, player2, player3, player4` (BKMS IDs, `player4` optional). See `scripts/templates/teams-template.csv`.

   ```bash
   npm run import:teams -- data/teams.xlsx --dry-run
   ```

   ```bash
   npm run import:teams -- data/teams.xlsx
   ```

   The file is the source of truth for the teams it lists: rosters are replaced, and a player listed on a new team is moved off their old one. Teams with fewer than 3 players, unknown BKMS IDs, or a player on two teams stop the import before anything is written.

Both scripts accept `.xlsx` (first sheet) or `.csv`, print a summary, and never print passwords. Make at least one row `role = admin` so someone can manage the app.

## Importing referees and scorekeepers

One Excel or CSV file, two commands. Columns: `bkms_id, first_name, last_name, center, role, password, court`.
`role` is `referee` or `scorekeeper`; every official needs their own `password`. `court` is optional (`3` or `Court 3`).

```bash
npm run import:members -- data/officials.xlsx --dry-run
npm run import:members -- data/officials.xlsx
npm run assign:courts -- data/officials.xlsx --courts 6 --dry-run
npm run assign:courts -- data/officials.xlsx --courts 6
```

`assign:courts` keeps any court you filled in and spreads everyone else evenly. Rule: every court needs at least
1 referee and 1 scorekeeper (up to 2 scorekeepers: stats, then clock). If the file can't cover every court, nothing is
saved and the script says which courts are short. A court with one scorekeeper has them run stats and the clock.
The file is the full crew list for Courts 1 to N. Admins can still adjust crews in Admin → Courts.
