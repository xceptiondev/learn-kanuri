# Phase 0 — Plan for Review

Status: **Awaiting product-owner review.** No app code is written until this plan is approved (SPEC §19).

Delivered in Phase 0:

| Item | File | State |
|---|---|---|
| Consolidated spec | `docs/SPEC.md` | Done |
| Architecture, folder structure, SDK inventory | this file | Draft for review |
| STRIDE threat model, incident runbook | `docs/SECURITY.md` | Draft for review |
| Data Protection Impact Assessment | `docs/DPIA.md` | Draft — needs legal/DPO review |
| Requirement → implementation map | `docs/COMPLIANCE.md` | Skeleton, updated every phase |
| Database schema with RLS | `supabase/migrations/0001_init.sql` | Draft, **tested** (11/11 RLS checks pass on Postgres 16) |
| RLS acceptance tests | `supabase/tests/rls_tests.sql`, `scripts/test-rls.sh` | Passing; a deliberately broken policy was caught |

Not yet done in Phase 0 (needs your accounts or decisions): GitHub repo + CI, Supabase dev/staging/prod projects, EAS project. See "Decisions needed" at the end.

---

## 1. Technology decisions

| Area | Choice | Why |
|---|---|---|
| App framework | Expo, latest stable SDK at kickoff (SDK 56+), React Native, TypeScript strict | Expo SDK 54+ ships React Native that targets Android 16 / API 36 by default with edge-to-edge always on, which matches SPEC §2 |
| minSdk | **24 (Android 7.0)** | Lowest version current Expo supports; covers older Tecno/Itel/Infinix phones still common in Borno. Revisit if an SDK drops it. |
| Navigation | Expo Router (file-based) | Typed routes; deep-link allow-list in one place |
| Styling | NativeWind (Tailwind) | Matches your React/Tailwind skills |
| Local data | expo-sqlite + FTS5 full-text index | Offline-first dictionary search with diacritic folding |
| Audio | expo-audio (playback + on-device recording) | Maintained Expo module; no extra native deps |
| Secure storage | expo-secure-store (Android Keystore) | Tokens only; never AsyncStorage |
| Backend | Supabase: Auth, Postgres + RLS, Storage, Edge Functions | Uses the new `sb_publishable_…` / `sb_secret_…` keys (legacy anon/service_role keys are being retired) |
| Validation | zod (shared schemas app ↔ Edge Functions) | One definition of every payload |
| i18n | i18next + react-i18next | English, Hausa; Kanuri later |
| Google sign-in | Android Credential Manager via a maintained Expo-compatible module (chosen in Phase 5 after a 16 KB / API 36 check) | Legacy Google Sign-In SDK is deprecated |
| Crash reporting | Sentry React Native, PII scrubbing, no replay, off in Kids mode, no user ID for under-18s | Privacy-preserving diagnostics |
| Adult analytics | Self-hosted-style event table in Supabase or PostHog (decide Phase 7) | Avoids ad-ID-based analytics entirely |
| Ads | react-native-google-mobile-ads behind `ADS_ENABLED=false` | Families-compatible configuration (SPEC §9) |
| Tests | Jest + React Native Testing Library; Maestro E2E; pgTAP for RLS (Phase 5) | |
| CI | GitHub Actions: typecheck, lint (eslint-plugin-security), tests, RLS tests, `npm audit`, gitleaks, SBOM (CycloneDX) | |
| Builds | EAS Build (cloud), Play App Signing, .aab | No local Android SDK needed |

## 2. Architecture

```
┌──────────────────────────── Phone (untrusted) ────────────────────────────┐
│  Learner profiles (device-only)  ─┐                                        │
│   • Kids (<13)  • Teen (13–17)    │  SQLite: content pack + progress + SRS │
│   • Adult (18+) ──────────────────┼─ optional Supabase session (SecureStore)│
│  Parent gate guards switching     │  Audio cache (checksum-verified)       │
└──────────────┬────────────────────┴────────────────────────────────────────┘
               │ HTTPS only, publishable key + user JWT, Play Integrity token
   ════════════╪══════════ TRUST BOUNDARY ═══════════════════════════════════
               ▼
┌──────────────── Supabase (production project, paid plan) ─────────────────┐
│ Auth (PKCE, OTP, Google, CAPTCHA, custom SMTP, MFA for staff)              │
│ Postgres: RLS forced on every table, SECURITY DEFINER functions            │
│ Storage: submissions (private, no client policies) │ audio (public) │ packs │
│ Edge Functions (secret key): request-upload-url, finalize-submission,      │
│   publish-clip, delete-account, export-my-data, web-deletion-request,      │
│   min-version, verify-integrity                                            │
└──────────────┬─────────────────────────────────────────────────────────────┘
               │ ffmpeg worker (see Decision D5) re-encodes + strips metadata
               ▼
┌── Admin web dashboard (separate app, staff only, MFA required) ───────────┐
│ Content workflow Draft→Review→Approved→Published, moderation queue,        │
│ reports, bans, kill switches, audit log viewer                             │
└────────────────────────────────────────────────────────────────────────────┘
```

Key design choices:
- **Under-18 profiles never talk to the backend** except to download public content packs and audio. No account, no user ID, no analytics.
- **Profiles live on the device.** One phone can hold several learners. Only an adult profile can be linked to a Supabase account. Opening an adult profile or Settings from a child profile requires the parent gate.
- **Content is shipped as versioned, SHA-256-verified packs** (SQLite or JSON in a zip) so the app works fully offline and content updates don't need an app release.
- **Uploads never go straight from the app into a public place.** App → signed URL into the private bucket → validation and re-encoding → moderator approval → published copy in the public `audio` bucket.

## 3. Folder structure (monorepo)

```
learn-kanuri/
├─ apps/
│  ├─ mobile/                      # Expo app
│  │  ├─ app/                      # Expo Router routes
│  │  │  ├─ (onboarding)/          # welcome, age screen, mode pick, parent gate setup
│  │  │  ├─ (kids)/                # Kids-mode tabs (no ads, no links)
│  │  │  ├─ (main)/                # Teen/Adult tabs: home, learn, dictionary, phrases, profile
│  │  │  ├─ account/               # sign-in, my data, export, delete (adults only)
│  │  │  └─ _layout.tsx            # profile + age-band guard, deep-link allow-list
│  │  ├─ src/
│  │  │  ├─ features/              # lessons, dictionary, phrasebook, stories, community, ads
│  │  │  ├─ db/                    # SQLite schema, migrations, FTS, pack loader + checksum
│  │  │  ├─ profiles/              # device profiles, age bands, parent gate
│  │  │  ├─ security/              # secure storage, integrity, consent records
│  │  │  ├─ privacy/               # disclosure screens, consent state
│  │  │  ├─ config/                # remote config, kill switches, feature flags
│  │  │  ├─ i18n/                  # en.json, ha.json, kr.json
│  │  │  └─ ui/                    # design system, fonts (Kanuri Latin + Ajami)
│  │  ├─ e2e/                      # Maestro flows
│  │  └─ app.config.ts             # no secrets; env via EAS
│  └─ admin/                       # separate web dashboard (staff only)
├─ packages/
│  └─ shared/                      # zod schemas, types, content-pack format
├─ supabase/
│  ├─ migrations/                  # 0001_init.sql …
│  ├─ functions/                   # Edge Functions (Deno)
│  └─ tests/                       # RLS tests (pgTAP from Phase 5)
├─ content/
│  ├─ seed/                        # CSV/JSON with [KANURI: …] placeholders
│  └─ tools/                       # import + validation scripts
├─ docs/                           # SPEC, SECURITY, DPIA, COMPLIANCE, DATA_SAFETY, …
├─ scripts/
└─ .github/workflows/              # CI
```

## 4. SDK inventory (planned)

Every SDK must be justified here before it is added (SPEC §6.8).

| SDK | Purpose | Reachable by under-18s? | Data it handles | Child-safe status | Phase |
|---|---|---|---|---|---|
| expo, expo-router, expo-sqlite, expo-audio, expo-secure-store, expo-file-system, expo-crypto, expo-localization | Core app | Yes | Local only | No data leaves device | 1 |
| @supabase/supabase-js | Content download; adult auth/sync | Yes (public content only, no session) | Adult: email, user ID, progress | Under-18s send no personal data | 2/5 |
| i18next | UI translations | Yes | None | Safe | 1 |
| zod | Validation | Yes | None | Safe | 1 |
| @sentry/react-native | Crash reports | Teen: yes, anonymous. Kids: **disabled** | Stack traces, device model (scrubbed) | Needs config review against Families policy before release | 7 |
| Credential Manager module (TBD) | Google sign-in | **No** (adult only, behind age screen) | Google account email | Not used for children | 5 |
| expo-notifications | Local reminders only | Yes (opt-in) | None (no push token sent) | Safe | 7 |
| Play Integrity module (TBD) | Abuse protection for uploads/account actions | **No** | Integrity verdict | Adult flows only | 8 |
| Play In-App Updates module (TBD) | Update prompts | Yes | None | Safe | 7 |
| react-native-google-mobile-ads | Ads (flag off) | Teens only, child-directed; **never Kids** | Ad requests (no AAID for under-18s) | Google Mobile Ads is a Families self-certified SDK; verify version at Phase 8 | 8 |
| Google UMP (via the ads SDK) | Ad consent for adults | No | Consent state | Adults only | 8 |
| Analytics (TBD) | Adult product analytics | **No** | Events, no ad ID | Adults only | 7 |

## 5. Data inventory (feeds DATA_SAFETY.md)

| Data | Who | Where | Purpose | Shared? | Retention |
|---|---|---|---|---|---|
| Age band, learner name/avatar, progress | All profiles | Device only | App function | No | Until profile deleted |
| Email address | Adults with account | Supabase | Sign-in | No (processor only) | Until account deletion |
| User ID, progress, favorites, SRS | Adults with account | Supabase | Sync | No | Until account deletion |
| Voice recordings (community) | Adults who contribute | Supabase Storage | Publish pronunciations; research reuse **only with separate consent** | Published publicly if approved | Rejected: 30 days; approved: until withdrawn |
| Consent records | Adults | Supabase | Legal accountability | No | Account lifetime + legal period (TBD with lawyer) |
| Reports, blocks | Adults | Supabase | Safety | No | 12 months after closure (TBD) |
| Crash diagnostics | Teens/adults | Sentry | Stability | Processor | 90 days |
| Practice recordings (speak & compare) | All | Device memory only | Pronunciation practice | No | Deleted after exercise |
| Ad interactions | Adults (personalized only with consent); teens non-personalized | Google | Ads | Yes (Google) | Per Google policy |

## 6. Phase 1 acceptance criteria (what "done" means next)

1. App installs on a low-end Android 7–16 device; cold start under 3 s on the Tecno Hot 12 Play benchmark.
2. Edge-to-edge renders correctly on Android 15/16; predictive back works on every screen.
3. Neutral age screen: no default, no hints; produces the correct mode for 9, 15 and 30. Exact birth year is never stored.
4. Multiple device profiles; parent gate required to leave Kids mode or open Settings from a child profile.
5. Placeholder content pack loads offline, and its checksum is verified (a tampered pack is rejected).
6. Kanuri Latin special letters and an Ajami RTL sample render correctly (screenshot evidence).
7. Unit tests + first Maestro flow (onboarding) pass in CI. COMPLIANCE.md is updated.

## 7. Known technical risks

| Risk | Plan |
|---|---|
| Audio re-encoding can't run inside Supabase Edge Functions (no native ffmpeg) | Small ffmpeg worker (e.g. Cloud Run) triggered after upload; until then, uploads stay disabled by kill switch. **Decision D5.** |
| `postgres` role behaviour with FORCE RLS differs between plain Postgres (tests) and hosted Supabase | Re-run the same tests on `supabase start` in Phase 5 before any real data. |
| Some community native modules may lag on 16 KB page-size support | Check each module in Play Console's app bundle explorer before adoption. |
| Self-declared age is weak "verification" under NDPA s.31 | Mitigated by never collecting personal data from under-18s; confirm with lawyer/DPO (DPIA §6). |
| Ad revenue likely low (child-directed fill, local rates) | Ads are optional; plan alternate funding (grants, NGOs, supporters). |

## 8. Decisions needed from you

| # | Decision | Default if you don't choose |
|---|---|---|
| D1 | Play Console account: personal (needs 12 testers × 14 days) or organization (needs registered business + D-U-N-S)? | Personal |
| D2 | Final app name, package ID (e.g. `ng.learnkanuri.app`), and domain for website/app-ads.txt/emails | "Learn Kanuri", decided at Phase 1 |
| D3 | Where to keep building: here in the cloud workspace (you get files + EAS cloud builds) or on your computer (connect a folder in the Claude desktop app) | Cloud workspace |
| D4 | Supabase region for production (data residency / cross-border transfer under GAID) | Closest available region to Nigeria; documented in DPIA |
| D5 | Audio processing worker host (Cloud Run / Fly.io / VPS) | Decide in Phase 6 |
| D6 | Who reviews language content and moderates community audio (names/roles, not passwords) | Admin role = you until assigned |
| D7 | Content licence for the app's own content (e.g. CC BY-SA 4.0) | CC BY-SA 4.0 |
