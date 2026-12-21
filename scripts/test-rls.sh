#!/usr/bin/env bash
# Runs the schema + RLS acceptance tests against a throwaway Postgres database.
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres ./scripts/test-rls.sh
# In Phase 5 this is replaced by `supabase start` + `supabase test db` (pgTAP) in CI.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="lk_rls_$$"
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "create database $DB;"
trap '$P -d postgres -c "drop database if exists $DB;"' EXIT
$P -d "$DB" -f supabase/tests/_supabase_stub.sql
$P -d "$DB" -f supabase/migrations/0001_init.sql
$P -d "$DB" -f supabase/tests/rls_tests.sql 2>&1 | grep -E "PASS|FAIL|ERROR"
