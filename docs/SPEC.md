# Learn Kanuri — Product & Engineering Specification

> Single source of truth for the build. Every phase must satisfy this file.
> When this file and any other instruction conflict, stop and ask the product owner.

Build a production-quality mobile app called "Learn Kanuri" (working title) for learning the Kanuri language, spoken mainly in Borno State, Nigeria, and around Lake Chad. Build it with Expo (latest stable SDK) + React Native + TypeScript (strict mode) + Expo Router + NativeWind (Tailwind). Android first, iOS later. It must run smoothly on low-end Android phones (2–3 GB RAM) with slow or unreliable internet.

## 0. GUIDING PRINCIPLES
1. Secure and private by design: security, privacy and store compliance are requirements from Phase 0, not later features.
2. Follow these standards and name them in the docs:
   - OWASP MASVS v2.1 (including MASVS-PRIVACY) for the mobile app, tested with OWASP MASTG v2
   - OWASP ASVS 5.0 for the backend, Edge Functions and admin web dashboard
   - OWASP Mobile Top 10
   - WCAG 2.2 AA for accessibility
   - Google Play Developer Program Policies (User Data, Families, User Generated Content, Ads, Payments, Target API level)
   - Nigeria Data Protection Act 2023 (NDPA) and its General Application and Implementation Directive 2025 (GAID)
3. Data minimization: if a feature works without personal data, it collects none.
4. Never trust the client: the backend enforces every permission rule.
5. If a requirement can't be met, stop and say so. Never take a silent shortcut.
6. Maintain COMPLIANCE.md mapping every requirement in this spec to where it is implemented and how it was tested.

## 1. CRITICAL CONTENT RULE
Do NOT invent, guess or machine-translate any Kanuri words, sentences, proverbs or pronunciations. Use clearly marked placeholders like "[KANURI: hello]" until verified content is imported. All content lives in editable JSON/CSV seed files, not in code.

## 2. ANDROID PLATFORM AND BUILD REQUIREMENTS
- targetSdkVersion 36 (Android 16), as Google Play requires for new apps and updates. Choose a minSdk that still covers older low-end phones (justify it).
- Support 16 KB memory page sizes. Use only 16 KB-compatible native libraries and verify in the Play Console app bundle explorer.
- Edge-to-edge layout with correct window insets. Predictive back navigation support, no deprecated back handling.
- Android App Bundle (.aab) with Play App Signing. Upload key managed through EAS credentials and backed up securely.
- Google sign-in through Android Credential Manager. Do not use the deprecated legacy Google Sign-In SDK.
- Runtime permissions requested at the moment of use. The only dangerous permission is RECORD_AUDIO. Remove any permission SDKs add that we don't need (manifest tools:node="remove"). Audit the final merged manifest.
- In-app updates (Play In-App Updates API) plus a server-side minimum-version check that can force an update for security fixes.

## 3. AUDIENCES AND AGE RULES
Onboarding shows a neutral age screen: the user enters their age or year of birth, with no default value, no hint about which age "unlocks" features, and no nudging. The result decides the experience:
- Under 13 → Kids mode
- 13–17 → Teen learner mode
- 18+ → Adult modes (Newcomer or Native reader)
Store the age band only, on the device, never the exact birth date.

Rules:
- Under the NDPA, everyone under 18 is a child, and processing their personal data needs verified parent/guardian consent. Therefore everyone under 18 uses the app with NO account, NO uploads, NO personal data leaving the device and NO analytics. Progress is saved on the device only.
- Kids mode: big buttons, picture cards, audio-first. No ads, no external links, no sharing, no community features except admin-approved audio, no contributor names. A parent gate (an adult challenge, not a birthday question) protects Settings and leaving Kids mode.
- Teen learner mode: full learning experience, no account features. Ads (if ever enabled) are child-directed and non-personalized.
- Newcomer mode (NGO workers, health workers, visitors) and Native reader mode (learning to read and write Kanuri): optional account for sync and contributing audio.
- Never send the Android Advertising ID (AAID) or any hardware identifier (IMEI, MAC, SSID, BSSID, serial numbers) for under-18 users or users of unknown age.
- Every SDK reachable by children or users of unknown age must be approved for child-directed use. Anything else sits behind the age screen.

## 4. CORE FEATURES
1. Lessons and quizzes: units → lessons → exercises (listen-and-choose, picture match, word order, fill in the blank, type the word, speak and compare). Speak-and-compare recordings stay on the device and are deleted after the exercise. XP, streaks, levels, badges, progress map, spaced-repetition review.
2. Dictionary: Kanuri ↔ English ↔ Hausa with fuzzy, diacritic-insensitive search (special letters such as ǝ), helper key row, entry pages (meaning, example, audio, related words, optional Ajami spelling), favorites, Word of the Day.
3. Phrasebook: greetings, family, market and money, health and clinic, directions, numbers and time, religion and courtesy, emergencies. Normal and slow audio, offline save, share as image cards (adults only, no tracking links).
4. Proverbs and stories: literal and real meaning. Illustrated stories with read-along highlighting synced to audio.
5. Community audio (adults with accounts only): record pronunciations for entries without audio. Recordings go to a private moderation queue and are published only after admin approval. Contributor credit is opt-in.

## 5. APP ESSENTIALS
- Offline-first (expo-sqlite), audio downloadable per unit, low data mode.
- Backend: Supabase (Auth, Postgres, Storage, Edge Functions). Separate dev, staging and production projects.
- Local daily reminders (opt-in, never default-on for under-18s), dark mode, scalable text, screen-reader labels, high contrast, 48dp touch targets, reduced-motion support, WCAG 2.2 AA contrast.
- Interface in English and Hausa (Kanuri later, via i18n files).
- Global search, favorites, history, in-app feedback, "Report a content error".
- Friendly error messages that never reveal stack traces, queries or internal IDs.

## 6. SECURITY REQUIREMENTS
6.1 Threat model: before coding, write SECURITY.md with a STRIDE threat model covering assets, attackers and mitigations. Update it every phase.

6.2 Secrets: no secrets in the app bundle or repo. The client gets only the Supabase publishable key (`sb_publishable_…`) and AdMob app IDs. The Supabase secret key (`sb_secret_…`, replaces legacy `service_role`) lives only in Edge Functions. EAS environment secrets, .env.example, .gitignore, gitleaks in pre-commit and CI.

6.3 Authentication:
- Supabase Auth with the PKCE flow: email OTP/magic link and Google sign-in through Credential Manager.
- Tokens stored only in expo-secure-store (Android Keystore). Never AsyncStorage for tokens or personal data.
- Short-lived access tokens with refresh rotation, sign-out on all devices, session revocation on account deletion.
- Auth redirects use verified Android App Links (Digital Asset Links), never custom schemes.
- Rate limiting and lockout on OTP/sign-in. MFA (TOTP) required for admin accounts.

6.4 Authorization:
- Row Level Security on EVERY table, deny by default, explicit policies: users access only their own rows; content is public read-only; only admins write content or moderate.
- Admin role stored where users can't modify it. Privileged actions run in Postgres functions or Edge Functions.
- Automated RLS tests: user A can't read or modify user B's data; a normal user can't call admin actions.
- The admin/moderation dashboard is a separate access-restricted web app, not part of the mobile app.

6.5 Uploads (highest-risk feature):
- Private bucket for new uploads; published only after approval via a public bucket or short-lived signed URLs.
- Server-side validation: real file type (magic bytes), max 2 MB, max 15 s, server re-encoding, metadata stripped, server-generated random file names.
- Per-user daily limits, account-age limits, the ability to ban users, audit log of every moderation action.

6.6 Network and storage:
- HTTPS/TLS only, cleartext disabled via Network Security Config. No WebViews unless essential; if used, JavaScript off where possible and no file access.
- Exclude tokens and personal data from Android Auto Backup. Encrypt sensitive local data at rest.
- No personal data in logs. No verbose logging in release builds.

6.7 Input and integrity:
- Server-side schema validation (zod) on all inputs, output escaping in the admin dashboard, parameterized queries only.
- Downloaded content packs verified with SHA-256 checksums before use. Deep links validated against an allow-list.

6.8 Code and supply chain:
- Lockfiles committed, pinned versions, Dependabot/Renovate, npm audit, justification for every new dependency.
- SDK inventory (name, version, purpose, data collected, child-safe yes/no) in COMPLIANCE.md, plus a generated SBOM (CycloneDX).
- Hermes enabled. R8/ProGuard minification for release builds.
- CI (GitHub Actions) on every pull request: type check, lint (including security rules), unit tests, RLS tests, dependency audit, secret scan.
- Play Integrity API verified on the server for upload and account actions. Never block basic learning on rooted devices.

6.9 Operations:
- Remote config kill switches: disable uploads, disable ads, force update, emergency notice.
- Daily database backups with a tested restore. Supabase security advisors and alerts enabled.
- Incident response runbook in SECURITY.md, including notifying the Nigeria Data Protection Commission (NDPC) of a qualifying personal-data breach within 72 hours.
- Security contact and responsible-disclosure policy in the README and the app's About page.

## 7. PRIVACY AND DATA PROTECTION
- Privacy policy inside the app and on a public web URL, accurately listing data collected, purposes, lawful basis, every third party/SDK, retention, deletion process, user rights and contact.
- Prominent in-app disclosure immediately before the microphone permission request and before any data collection a user wouldn't expect. Consent requires a clear affirmative tap; backing out never counts. The app keeps working if the user declines.
- Account deletion: an in-app path AND a public web page to request deletion without reinstalling. Deleting the account deletes associated data, except disclosed legally required retention.
- User rights screens: view my data, export (JSON), correct profile, withdraw consent, delete account.
- Retention rules defined and enforced (inactive accounts, rejected uploads, logs purged on schedule).
- Crash reporting with PII scrubbing, no session replay, no user IDs for under-18s, disabled in Kids mode.
- DATA_SAFETY.md table for the Play Console Data safety form, covering the app and every SDK.
- DPIA.md draft under the NDPA/GAID, since the app serves children.
- Document where Supabase data is hosted; treat hosting outside Nigeria as a cross-border transfer under the GAID.

## 8. USER-GENERATED CONTENT AND CHILD SAFETY
- Users accept Terms of Use and Community Guidelines (separate from the privacy policy) before uploading; this step can't be skipped.
- Every community clip has two separate, clearly labeled actions: "Report this audio" and "Block this contributor".
- Reports go to the admin queue with priority levels; content with multiple reports is hidden pending review.
- Published standards explicitly prohibit child sexual abuse and exploitation (CSAE); a named child-safety contact; illegal content removed promptly and reported to the relevant authorities.
- Children never see unmoderated community content.

## 9. ADS AND MONETIZATION (build ready, switched OFF)
- react-native-google-mobile-ads behind an `ADS_ENABLED` remote flag defaulting to false; Google test ad unit IDs only.
- The ads SDK is never initialized before the age screen, and never in Kids mode.
- Under 18 or unknown age: tagForChildDirectedTreatment = true, maxAdContentRating = G, non-personalized ads, Families self-certified ad sources only.
- Adults: Google UMP consent before any ad request.
- Banners only on home, dictionary and phrasebook screens. Never in lessons or quizzes. No interstitials that interrupt learning, no disguised ads, no accidental-tap placements; every ad clearly dismissible and labeled. Optional rewarded ad for adults only.
- Any future "Remove ads"/supporter purchase uses Google Play Billing, verified on the server.

## 10. STORE AND RELEASE COMPLIANCE
- Play Console declarations prepared from code: target audience and content (includes children), ads declaration, content rating questionnaire (accurate, including UGC), Data safety form, app access instructions with a demo reviewer account.
- Accurate store listing; no misleading claims.
- Internal testing → closed testing → production. CLOSED_TEST_PLAN.md for at least 12 testers opted in continuously for 14 days.
- iOS (later): App Store equivalents — privacy nutrition labels, in-app account deletion, App Tracking Transparency where needed, Kids Category rules.

## 11. DATA AND CODE QUALITY
- Clear folder structure. Typed models: Word, Phrase, Lesson, Exercise, Proverb, Story, AudioClip, UserProgress, Submission, Report, Block, ModerationAction, ConsentRecord.
- Content import script (CSV/JSON → SQLite seed) with validation that flags placeholders and missing audio.
- README: setup, environments, adding content, EAS development builds (ads don't run in Expo Go), turning on ads, release steps.

## 12. REAL-WORLD USAGE (Nigerian context)
- Shared family phones: multiple learner profiles per device, each with its own progress and age band. Switching profiles, or reaching an adult's signed-in account from a child profile, requires the parent gate. Account data, uploads and settings are never visible from a child profile.
- Scripts and orthography: Kanuri Latin special letters rendered with an embedded font, tested on real devices. Ajami (Arabic-script) fields need right-to-left layout, a proper Arabic-script font and correct mixed-direction text. Every entry carries orthography and dialect tags.
- Data costs: show download size before every download; "Download on Wi-Fi only" option; low data mode disables audio pre-fetching and ad preloading. No video ads, ever.
- Low literacy: every instruction screen has an audio version and icons.

## 13. CONTENT PIPELINE AND RIGHTS
- Admin workflow: Draft → Language review → Approved → Published, with reviewer and date recorded.
- Versioned content packs updated over the air without an app release, with delta downloads and rollback.
- Every entry stores source, contributor and licence, so attribution can be shown.
- Community voice recordings: contributors accept a contributor agreement granting the licence to publish. Any reuse beyond the app (e.g. a research or speech-technology dataset) needs a SEPARATE optional consent. Withdrawing consent removes the recording from future use.

## 14. TESTING AND QUALITY
- Unit tests, component tests, end-to-end tests (Maestro) for onboarding, age screen, lessons, offline use, sign-in, upload, report/block and account deletion.
- Performance budgets on a low-end Android phone: cold start under 3 s, smooth scrolling, a small download size (target to be set), no memory leaks in audio playback. CI fails if the bundle grows past budget.
- Test fully offline, on slow 3G, and with airplane mode toggled mid-download/upload.
- Accessibility testing with TalkBack and the largest font size.
- Play Console pre-launch report; monitor Android vitals (crash and ANR rates) after release.

## 15. PRODUCT ANALYTICS (adults only)
- Privacy-friendly event analytics only for consenting adults. None for under-18s or unknown age. No advertising ID. Listed in DATA_SAFETY.md.
- Internal dashboard: active learners, lessons completed, content gaps, missing audio.

## 16. AUTH AND ABUSE PROTECTION
- Custom SMTP for auth emails on the project's own domain, with link tracking disabled.
- CAPTCHA (Supabase Auth CAPTCHA with hCaptcha or Cloudflare Turnstile) on sign-up and sign-in.
- Rate limits on report submissions; automatic hold for clips with multiple reports.

## 17. ADS READINESS
- Developer website (landing page, privacy policy, Terms, account-deletion page, support contact) on the project domain, with app-ads.txt at the root, listed in the Play Store listing.
- Frequency rules: at most one banner on screen, no ads in the first session, no ads during audio playback.
- AD_POLICY.md: AdMob sensitive categories to block (e.g. gambling, alcohol, dating, sexual content, politics, religion) and the max ad content rating.
- Registered test devices; never live ads in development builds.

## 18. OPERATIONS AND MAINTENANCE
- Production on a paid Supabase plan before launch (no inactivity pausing, managed backups). Free plans for dev only.
- Audio served through cached CDN storage; budget alerts on all paid services.
- MAINTENANCE.md: yearly target-API upgrades, monthly dependency updates, Expo SDK upgrade plan, key rotation, quarterly backup-restore drill.
- In-app Help/FAQ, support email, remotely controlled emergency notice banner.
- Store listing material in English and Hausa, category "Education", accurate data-use summary.

## 19. BUILD ORDER
Stop for product-owner review after each phase. Each phase ends with updated COMPLIANCE.md and passing tests.

- Phase 0: SECURITY.md threat model, DPIA draft, repo, CI, secret scanning, environments, data schema with RLS designed up front, SDK inventory.
- Phase 1: Navigation, design system, edge-to-edge and predictive back, onboarding with neutral age screen, profiles and parent gate, offline SQLite with placeholder data.
- Phase 2: Dictionary, phrasebook, audio playback, favorites, search, checksum-verified downloads.
- Phase 3: Lessons, quizzes, XP/streaks, spaced repetition, on-device voice practice.
- Phase 4: Proverbs and stories with read-along.
- Phase 5: Auth (PKCE, Credential Manager, SecureStore, App Links, CAPTCHA, custom SMTP), sync, RLS policies and RLS tests, in-app and web account deletion, user rights screens.
- Phase 6: Community audio (Terms acceptance, contributor agreement, private bucket, server validation, limits), report and block, separate admin dashboard with MFA, content workflow and audit log.
- Phase 7: Privacy policy, Terms, notifications, accessibility audit (WCAG 2.2 AA), i18n, in-app updates, kill switches, adult analytics.
- Phase 8: Ads behind the flag (age gating, UMP, child-directed treatment, AD_POLICY.md), Play Integrity, performance tuning on a low-end device, developer website with app-ads.txt.
- Phase 9: Release gate — OWASP MASVS L1 + MASVS-PRIVACY checklist with evidence; MobSF scan of the release AAB/APK with all high/critical findings fixed; merged-manifest permission audit; 16 KB and API 36 checks; no secrets in the bundle; DATA_SAFETY.md matches behavior; then EAS production build and closed test.
