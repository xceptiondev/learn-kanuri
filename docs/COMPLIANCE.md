# COMPLIANCE.md — Requirement Traceability

Updated at the end of every phase. Status: ⬜ planned · 🟨 in progress · ✅ done with evidence · ⚠️ blocked/needs decision

| Spec § | Requirement | Phase | Implementation | Evidence | Status |
|---|---|---|---|---|---|
| 0.6 | Traceability file maintained | 0 | This file | — | ✅ |
| 1 | No invented Kanuri; placeholders | 0–2 | `entries.is_placeholder` generated column; import validator | Schema | 🟨 |
| 2 | targetSdk 36, 16 KB pages, edge-to-edge, predictive back | 1 | Expo SDK 56+ defaults; bundle explorer check | — | ⬜ |
| 2 | Credential Manager, no legacy Google Sign-In | 5 | Module TBD | — | ⬜ |
| 2 | Minimal permissions, merged-manifest audit | 1, 9 | `tools:node="remove"` config plugin | — | ⬜ |
| 3 | Neutral age screen, age band only | 1 | `(onboarding)/age` | — | ⬜ |
| 3 | No accounts/uploads/analytics for under-18s | 1, 5 | Profile guard; `profiles.adult_attested` check constraint | Schema | 🟨 |
| 3 | No AAID/hardware IDs for under-18s | 8 | Ads config + manifest audit | — | ⬜ |
| 6.1 | STRIDE threat model | 0 | `docs/SECURITY.md` | — | ✅ |
| 6.2 | No secrets in bundle/repo; new Supabase keys | 0, 9 | `.env.example`, gitleaks, bundle scan | — | ⬜ |
| 6.4 | RLS on every table, deny by default | 0 | `0001_init.sql` | `rls_tests.sql` T10 ✅ | ✅ |
| 6.4 | User isolation | 0 | Own-row policies | T2, T3 ✅ | ✅ |
| 6.4 | No privilege escalation | 0 | Column grants; role table locked | T4, T5a ✅ | ✅ |
| 6.4 | Automated RLS tests | 0, 5 | `scripts/test-rls.sh` → pgTAP in CI | 11/11 pass; mutation caught | 🟨 |
| 6.5 | Private uploads, server validation, limits, audit log | 0, 6 | Bucket config; triggers; `moderate_submission()` | T5b, T6, T7 ✅ | 🟨 |
| 6.9 | Kill switches | 7 | `app_config` table | Schema | 🟨 |
| 6.9 | 72-hour NDPC breach notification runbook | 0 | `SECURITY.md` §7 | — | ✅ |
| 7 | Privacy policy, prominent disclosure, deletion (in-app + web), rights screens | 5, 7 | — | — | ⬜ |
| 7 | DPIA | 0 | `docs/DPIA.md` | Needs legal sign-off | ⚠️ |
| 8 | Terms before upload; report + block; CSAE standards | 6 | `reports`, `blocks`, `consent_records` tables | T8, T9 ✅ | 🟨 |
| 9 | Ads off, Families config, UMP | 8 | — | — | ⬜ |
| 10 | Closed test plan (12 testers × 14 days) | 9 | — | — | ⬜ |
| 12 | Multi-profile shared phones, Ajami RTL, data-cost controls | 1–2 | — | — | ⬜ |
| 13 | Content workflow, licence fields, research-reuse consent | 0, 6 | `content_status`, `source`, `licence`, `consent_research` | Schema | 🟨 |
| 14 | Performance budgets, E2E, TalkBack | 1+ | — | — | ⬜ |
| 16 | CAPTCHA, custom SMTP | 5 | Supabase Auth settings | — | ⬜ |
| 17 | Developer website + app-ads.txt, AD_POLICY.md | 8 | — | — | ⬜ |
| 18 | Paid Supabase plan for production; MAINTENANCE.md | 9 | — | — | ⬜ |
