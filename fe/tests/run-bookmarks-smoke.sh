#!/bin/bash
# Node 22+, and a production build in TEST_NEXT_DIST_DIR (default .next-bookmarks) are required.
# All test data lives in a disposable PostgreSQL cluster; no application data is changed.
set -eu
cd "$(dirname "$0")/../../be"
bookmark_smoke_root=$(mktemp -d /private/tmp/bookmarks-flow.XXXXXX)
bookmark_pg_bin=${SMOKE_PG_BIN:-/usr/local/opt/postgresql@16/bin}
bookmark_api_pid=
bookmark_fe_pid=
cleanup() {
  if [ -n "$bookmark_fe_pid" ]; then kill "$bookmark_fe_pid" 2>/dev/null || true; wait "$bookmark_fe_pid" 2>/dev/null || true; fi
  if [ -n "$bookmark_api_pid" ]; then kill "$bookmark_api_pid" 2>/dev/null || true; wait "$bookmark_api_pid" 2>/dev/null || true; fi
  "$bookmark_pg_bin/pg_ctl" -D "$bookmark_smoke_root/data" -m fast -w stop > "$bookmark_smoke_root/stop.log" 2>&1 || true
}
trap cleanup EXIT
trap 'exit 1' INT TERM
"$bookmark_pg_bin/initdb" -D "$bookmark_smoke_root/data" --locale-provider=icu --icu-locale=und --encoding=UTF8 --auth=trust -U bookmark_test > "$bookmark_smoke_root/init.log" 2>&1
"$bookmark_pg_bin/pg_ctl" -D "$bookmark_smoke_root/data" -l "$bookmark_smoke_root/pg.log" -o "-F -h '' -k $bookmark_smoke_root -p 55447 -c shared_buffers=16MB" -w start
"$bookmark_pg_bin/createdb" -h "$bookmark_smoke_root" -p 55447 -U bookmark_test bookmark_test
export TEST_DATABASE_URL="postgresql+psycopg://bookmark_test@/bookmark_test?host=$bookmark_smoke_root&port=55447"
.venv/bin/python -m pytest tests -q --tb=short
export DATABASE_HOST="$bookmark_smoke_root" DATABASE_PORT=55447 DATABASE_USERNAME=bookmark_test DATABASE_PASSWORD='' DATABASE_NAME=bookmark_test FORM_MANAGEMENT_SMOKE=1
export STUDENT_EXTRACTION_SMOKE=1 STUDENT_EXTRACTION_PDF_PATH="$bookmark_smoke_root/student-source.pdf"
.venv/bin/python ../fe/tests/serve_backend.py > "$bookmark_smoke_root/api.log" 2>&1 &
bookmark_api_pid=$!
cd ../fe
NEXT_DIST_DIR=${TEST_NEXT_DIST_DIR:-.next-bookmarks} BACKEND_API_URL=http://127.0.0.1:8001/api/v1 NODE_OPTIONS="--import=./tests/helpers/mock-student-pdf.mjs" node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100 > "$bookmark_smoke_root/fe.log" 2>&1 &
bookmark_fe_pid=$!
node --input-type=module - <<'JS'
for (const url of ['http://127.0.0.1:8001/health', 'http://127.0.0.1:3100/api/public/auth/session']) {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { await fetch(url, { signal: AbortSignal.timeout(1000) }); ready = true; break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error(`Test server did not start: ${url}`);
}
JS
if node --test tests/*.test.mjs tests/bookmarks-flow.integration.mjs tests/forms-flow.integration.mjs tests/portal-extractions-flow.integration.mjs > "$bookmark_smoke_root/tests.log" 2>&1; then
  tail -n 12 "$bookmark_smoke_root/tests.log"
else
  cat "$bookmark_smoke_root/tests.log"
  exit 1
fi
printf 'Test logs: %s\n' "$bookmark_smoke_root"
