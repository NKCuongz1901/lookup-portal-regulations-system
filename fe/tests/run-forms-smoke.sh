#!/bin/bash
# Run after: NEXT_DIST_DIR=.next-forms npm run build (Node 22+).
# Uses only a disposable PostgreSQL instance; Ctrl-C rolls back the test schema.
set -eu
cd "$(dirname "$0")/../../be"
forms_smoke_root=$(mktemp -d /private/tmp/forms-ui-pg.XXXXXX)
forms_pg_bin=${SMOKE_PG_BIN:-/usr/local/opt/postgresql@16/bin}
forms_api_pid=
forms_fe_pid=
cleanup() {
  if [ -n "$forms_fe_pid" ]; then kill "$forms_fe_pid" 2>/dev/null || true; wait "$forms_fe_pid" 2>/dev/null || true; fi
  if [ -n "$forms_api_pid" ]; then kill "$forms_api_pid" 2>/dev/null || true; wait "$forms_api_pid" 2>/dev/null || true; fi
  "$forms_pg_bin/pg_ctl" -D "$forms_smoke_root/data" -m fast -w stop > "$forms_smoke_root/stop.log" 2>&1 || true
}
trap cleanup EXIT
trap 'exit 0' INT TERM
"$forms_pg_bin/initdb" -D "$forms_smoke_root/data" --locale-provider=icu --icu-locale=und --encoding=UTF8 --auth=trust -U forms_test > "$forms_smoke_root/init.log" 2>&1
"$forms_pg_bin/pg_ctl" -D "$forms_smoke_root/data" -l "$forms_smoke_root/server.log" -o "-F -h '' -k $forms_smoke_root -p 55443 -c shared_buffers=16MB" -w start
"$forms_pg_bin/createdb" -h "$forms_smoke_root" -p 55443 -U forms_test forms_ui_test
export DATABASE_HOST="$forms_smoke_root" DATABASE_PORT=55443 DATABASE_USERNAME=forms_test DATABASE_PASSWORD='' DATABASE_NAME=forms_ui_test
export FORM_MANAGEMENT_SMOKE=1
.venv/bin/python ../fe/tests/serve_backend.py > "$forms_smoke_root/api.log" 2>&1 &
forms_api_pid=$!
cd ../fe
NEXT_DIST_DIR=.next-forms BACKEND_API_URL=http://127.0.0.1:8001/api/v1 node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100 > "$forms_smoke_root/fe.log" 2>&1 &
forms_fe_pid=$!
printf 'Form smoke UI: http://localhost:3100\nLogs: %s\n' "$forms_smoke_root"
wait
