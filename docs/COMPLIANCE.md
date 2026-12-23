# COMPLIANCE.md — Requirement Traceability

Updated at the end of every phase. Status: ⬜ planned · 🟨 in progress · ✅ done with evidence · ⚠️ blocked/needs decision

| Spec § | Requirement | Phase | Implementation | Evidence | Status |
|---|---|---|---|---|---|
| 0.6 | Traceability file maintained | 0 | This file | — | ✅ |
| 1 | No invented Kanuri; placeholders | 0–2 | `entries.is_placeholder`; `content/tools/build-pack.mjs` flags placeholders | `data.test.ts` asserts every bundled Kanuri field is a placeholder | ✅ |
| 2 | targetSdk 36, edge-to-edge, predictive back | 1 | Expo SDK 58 / RN 0.88 defaults. `predictiveBackGestureEnabled` is **off**: with it on, RN 0.88 never receives Back on Android 13–15 (it registers its handler only on Android 16+), so Back closed the app from every screen (found on a Redmi 12). On Android 16+ RN handles Back through the dispatcher either way. Turn on again once RN supports 13–15. | Prebuild manifest: targetSdk 36, `enableOnBackInvokedCallback=false`; test `backAndRestart.test.tsx` | ✅ |
| 2 | 16 KB page sizes | 9 | NDK 27 toolchain | Needs Play Console bundle explorer | ⬜ |
| 2 | Credential Manager, no legacy Google Sign-In | 5 | Module TBD | — | ⬜ |
| 2 | Minimal permissions, manifest audit | 1, 9 | `android.blockedPermissions` (13 incl. AD_ID) | Prebuild manifest: only INTERNET + VIBRATE; full merged-manifest audit at Phase 9 | 🟨 |
| 3 | Neutral age screen, age band only | 1 | `onboarding/age.tsx`, `profiles/age.ts` | `screens.test.tsx` (empty default, neutral wording, age cleared); `data.test.ts` (no age column) | ✅ |
| 3 | Parent gate for child space | 1 | `parent-gate.tsx`, `guards.ts`, `session.ts` | `logic.test.ts`, `screens.test.tsx` (lockout, allow-listed redirect) | ✅ |
| 3 | No accounts/uploads/analytics for under-18s | 1, 5 | Profile guard; `profiles.adult_attested` check constraint | Schema | 🟨 |
| 3 | No AAID/hardware IDs for under-18s | 8 | Ads config + manifest audit | — | ⬜ |
| 6.1 | STRIDE threat model | 0 | `docs/SECURITY.md` | — | ✅ |
| 6.2 | No secrets in bundle/repo; new Supabase keys | 0, 9 | `.env.example`, gitleaks in CI | CI `secrets` job; bundle scan at Phase 9 | 🟨 |
| 6.6 | No backup of personal data; no cleartext | 1 | `allowBackup=false`; release manifest has no cleartext | Prebuild manifest | ✅ |
| 6.7 | Content pack checksum; deep-link allow-list | 1 | `content/pack.ts`, `+native-intent.tsx`, `security/deepLinks.ts` | `data.test.ts` (tamper rejected), `logic.test.ts`, browser deep-link check | ✅ |
| 6.8 | CI: types, lint+security, tests, audit, secret scan; pinned actions; Dependabot | 1 | `.github/workflows/ci.yml`, `.github/dependabot.yml` | Steps run locally; first GitHub run on this PR | 🟨 |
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
| 12 | Multi-profile shared phones | 1 | Device profiles (max 8), gate on switch/add/settings | Tests + browser flow | ✅ |
| 12 | Kanuri Latin + Ajami RTL fonts | 1 | Noto Sans + Noto Naskh Arabic, `script-test.tsx` | fontTools glyph check; browser screenshot; device check pending | 🟨 |
| 12 | Data-cost controls | 2 | — | — | ⬜ |
| 13 | Content workflow, licence fields, research-reuse consent | 0, 6 | `content_status`, `source`, `licence`, `consent_research` | Schema | 🟨 |
| 14 | Contrast WCAG 2.2 AA | 1 | `ui/theme.ts` TEXT_PAIRS | `logic.test.ts` (10 pairs ≥ 4.5:1) | ✅ |
| 14 | E2E flow | 1 | `e2e/onboarding.yaml` (Maestro) | Needs device/emulator | 🟨 |
| 14 | Performance budgets, TalkBack | 1+ | — | Needs device | ⬜ |
| 16 | CAPTCHA, custom SMTP | 5 | Supabase Auth settings | — | ⬜ |
| 17 | Developer website + app-ads.txt, AD_POLICY.md | 8 | — | — | ⬜ |
| 18 | Paid Supabase plan for production; MAINTENANCE.md | 9 | — | — | ⬜ |
