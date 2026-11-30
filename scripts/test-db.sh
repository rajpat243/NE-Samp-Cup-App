#!/usr/bin/env bash
# Runs the Supabase migrations and permission tests against a throwaway local
# Postgres cluster. Needs Postgres 15+ binaries (initdb, pg_ctl, psql).
#   macOS:  brew install postgresql@16
#   Linux:  apt install postgresql
# Usage: scripts/test-db.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if ! command -v initdb >/dev/null 2>&1; then
  for d in /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin /usr/local/opt/postgresql@*/bin; do
    [ -x "$d/initdb" ] && PATH="$d:$PATH" && break
  done
fi
command -v initdb >/dev/null || { echo "Postgres binaries (initdb) not found" >&2; exit 1; }

# Postgres refuses to run as root; use the postgres user in containers.
RUN=()
if [ "$(id -u)" = "0" ]; then
  RUN=(runuser -u postgres --)
fi

WORK="$(mktemp -d)"
chmod 755 "$WORK"
[ "${#RUN[@]}" -gt 0 ] && chown postgres "$WORK"
PORT="${PGTEST_PORT:-54329}"
cleanup() {
  "${RUN[@]}" pg_ctl -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

"${RUN[@]}" initdb -D "$WORK/data" -U postgres --auth=trust >/dev/null
"${RUN[@]}" pg_ctl -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses='' -c wal_level=logical" -l "$WORK/log" -w start >/dev/null

PSQL=("${RUN[@]}" psql -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -X -q)

"${PSQL[@]}" -f "$ROOT/supabase/tests/auth_shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "applying $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -f "$ROOT/supabase/tests/rls_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
