#!/usr/bin/env bash
# Runs the schema + RLS acceptance tests against a throwaway Postgres database.
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres ./scripts/test-rls.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="lk_rls_$$"
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "create database $DB;"
trap '$P -d postgres -c "drop database if exists $DB;"' EXIT
$P -d "$DB" -f supabase/tests/_supabase_stub.sql
for f in supabase/migrations/*.sql; do $P -d "$DB" -f "$f"; done
for f in supabase/tests/rls_tests.sql supabase/tests/sync_tests.sql supabase/tests/community_tests.sql supabase/tests/moderation_tests.sql supabase/tests/publisher_tests.sql; do
  $P -d "$DB" -f "$f" 2>&1 | grep -E "PASS|FAIL|ERROR"
done
