#!/usr/bin/env bash
# Runs the migrations and SQL tests against a throwaway local Postgres cluster.
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
TMP=$(mktemp -d)
PORT=${PGPORT_TEST:-55432}
RUNAS=""
if [ "$(id -u)" = "0" ]; then chown -R nobody "$TMP"; RUNAS="runuser -u nobody --"; fi
trap '$RUNAS "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
$RUNAS "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
$RUNAS "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP -c timezone=UTC" -l "$TMP/log" start -w >/dev/null
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -t -o /dev/null)
"${PSQL[@]}" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f supabase/tests/checks.sql
"${PSQL[@]}" -f supabase/tests/notifications.sql
"${PSQL[@]}" -f supabase/tests/admins.sql
"${PSQL[@]}" -f supabase/tests/stats.sql
"${PSQL[@]}" -f supabase/tests/colors.sql
"${PSQL[@]}" -f supabase/tests/google_photo.sql
"${PSQL[@]}" -f supabase/tests/weekly_rule.sql
"${PSQL[@]}" -f supabase/tests/goals.sql
"${PSQL[@]}" -f supabase/tests/payments.sql
echo "SQL tests passed."
