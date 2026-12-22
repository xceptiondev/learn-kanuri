# Learn Kanuri

A secure, offline-first Kanuri language-learning app for the Kanuri community: lessons, dictionary, phrasebook with audio, proverbs and stories, and moderated community pronunciations.

**Status: Phase 1 (app shell, onboarding, profiles, parent gate, offline content) — awaiting review.** See `docs/PHASE1_NOTES.md`.

## Start here
1. `docs/SPEC.md` — the full specification every phase must meet
2. `docs/PHASE0_PLAN.md` — architecture, folder structure, SDK inventory, and **decisions needed**
3. `docs/SECURITY.md` — threat model and incident runbook
4. `docs/DPIA.md` — data protection impact assessment (draft, needs legal review)
5. `docs/COMPLIANCE.md` — requirement → implementation → evidence

## Mobile app
```bash
cd apps/mobile
npm ci
npm run typecheck && npx eslint . && npm test   # same checks as CI
npx expo start                                   # dev server
```
Content: edit `content/seed/pack-v1.json`, then `npm run build:pack` (validates, copies, updates the checksum).

## Database and access rules
`supabase/migrations/0001_init.sql` defines every table with Row Level Security forced on.

Run the access-rule tests against any local Postgres 15+:
```bash
PGHOST=/tmp PGPORT=5432 PGUSER=postgres ./scripts/test-rls.sh
```
Expected: 11 `PASS` lines (T1–T10, with T5 in two parts). From Phase 5 these move to `supabase test db` (pgTAP) in CI.

## Content rule
No Kanuri text is ever generated or machine-translated. Seed data uses `[KANURI: …]` placeholders until verified content is imported.

## Security
Report vulnerabilities to `security@<project-domain>` (placeholder). See `docs/SECURITY.md` §8.
