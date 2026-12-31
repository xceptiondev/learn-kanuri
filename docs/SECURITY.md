# SECURITY.md — Threat Model & Security Operations

Version 0.1 (Phase 0 draft). Reviewed and updated at the end of every phase.
Standards: OWASP MASVS v2.1 (+ MASVS-PRIVACY), MASTG v2 for testing, OWASP ASVS 5.0 for backend and admin web, OWASP Mobile Top 10.

## 1. Scope and assets

| ID | Asset | Why it matters |
|---|---|---|
| A1 | Children's privacy and safety | Highest priority; legal duty under NDPA s.31 and Play Families policy |
| A2 | Adult accounts (email, sessions) | Account takeover could be used to post abusive audio |
| A3 | Community audio, published and pending | Abuse vector; voices are personal data |
| A4 | Language content integrity | Wrong or tampered content harms learners and community trust |
| A5 | Admin/moderator access | Full control of content and users |
| A6 | Secrets: Supabase secret key, EAS/Play upload key, AdMob account | Compromise = total breach or app hijack |
| A7 | Availability and cost | Abuse could drain bandwidth budget or take content offline |
| A8 | Reputation with the Kanuri community | Inappropriate ads or content would end adoption |

## 2. Attackers

| ID | Attacker | Capability |
|---|---|---|
| T1 | Curious or malicious user | Modified APK, intercepting proxy, scripted API calls with the public key |
| T2 | Spammer or abusive uploader | Many accounts, bots, offensive or sexual audio |
| T3 | Account-takeover attacker | Phishing, credential stuffing, stolen phone |
| T4 | Scraper | Bulk download of content or user data |
| T5 | Malicious clone publisher | Repackaged app with malware or ads, using our name |
| T6 | Supply-chain attacker | Compromised npm package or SDK |
| T7 | Insider or compromised staff account | Moderator abusing access |
| T8 | Someone with physical access to a shared family phone | Child opening adult account, or adult reading child's data |

## 3. Trust boundaries

1. Phone ↔ Supabase (everything on the phone is untrusted; the publishable key is public by design)
2. Supabase Edge Functions ↔ database/storage (secret key; bypasses RLS)
3. Admin dashboard ↔ Supabase (staff, MFA)
4. Private `submissions` bucket ↔ public `audio` bucket (moderation gate)
5. Child profile ↔ adult profile on the same device (parent gate)

## 4. STRIDE analysis

| # | Component | Threat (STRIDE) | Attacker | Mitigation | Verified by |
|---|---|---|---|---|---|
| S1 | Auth | **S**poofing: credential stuffing / OTP brute force | T2, T3 | Passwordless OTP (6+ digit emailed code, done in Phase 5); Supabase auth rate limits; CAPTCHA on sign-in and Google sign-in still to add before launch | Phase 5 tests (sign-in flow); CAPTCHA: Phase 7 |
| S2 | Auth redirect | **S**poofing: another app intercepts magic link | T1 | Sign-in uses a typed code, not a link, so there is no link to intercept. If links are added later: PKCE + verified Android App Links; no custom schemes | Phase 5: not applicable |
| S3 | Admin | **S**poofing: stolen staff password | T3, T7 | Staff website requires password + authenticator code; every staff database function checks role and `aal2`; session in sessionStorage, 30 min idle sign-out | `moderation_tests.sql` M1 ✅ |
| S4 | Clone apps | **S**poofing: fake "Learn Kanuri" | T5 | Play App Signing, developer verification, Play Integrity on server for sensitive actions, published official link | Phase 8 |
| T-1 | Content packs | **T**ampering: modified pack via proxy or storage | T1 | HTTPS + SHA-256 checksum from manifest; reject on mismatch | Phase 1 test |
| T-2 | Database | **T**ampering: user edits another user's rows or roles | T1 | RLS forced on every table; column-level grants; roles only via SECURITY DEFINER functions | `rls_tests.sql` T3, T4, T9, T10 ✅ |
| T-3 | Uploads | **T**ampering: malicious file (polyglot, oversized, metadata) | T2 | Upload only to own folder with fixed name pattern (storage policy); bucket 1 MB + AAC/M4A only; filed via `submit_recording()` which checks ownership; ffmpeg probe + re-encode + metadata strip before publishing (6b) | `community_tests.sql` C2, C3 ✅; re-encode: 6b |
| T-4 | App binary | **T**ampering: repackaged APK calling APIs | T1, T5 | Play Integrity verdict for uploads/account actions; RLS still enforces everything | Phase 8 |
| R1 | Moderation | **R**epudiation: moderator denies an action | T7 | Append-only `moderation_actions`, written only inside the action function | `rls_tests.sql` T5b ✅ |
| R2 | Consent | **R**epudiation: dispute over what the user agreed to | — | Append-only `consent_records` with document version | Phase 5 |
| I1 | User data | **I**nformation disclosure: anon or other user reads profiles/progress | T1, T4 | RLS own-rows only; anon has no grants on user tables | `rls_tests.sql` T2, T3 ✅ |
| I2 | Drafts | **I**nformation disclosure: unpublished content leaks | T4 | `status = 'published'` read policies | `rls_tests.sql` T1 ✅ |
| I3 | Pending audio | **I**nformation disclosure: unmoderated audio reachable | T1 | Private bucket: uploaders may only insert, nobody else has client access; staff listen via signed URLs (6b) | `community_tests.sql` C2 ✅ |
| I4 | Device | **I**nformation disclosure: tokens in backups/logs | T8 | SecureStore only; Auto Backup exclusions; no PII logs; release logging off | Phase 5, MobSF |
| I5 | Children | **I**nformation disclosure: child data sent to third parties | — | No account, no analytics, no AAID for under-18s; Kids mode has no ads, no Sentry | Phase 1/7/8 |
| I6 | Contributor identity | **I**nformation disclosure: real names exposed | — | Credit copied only if opted in; public reads never join `profiles` | Schema review ✅ |
| D1 | Uploads/reports | **D**enial of service: flooding | T2 | 25 uploads + 20 submissions/day, 24 h account age, 30 reports/day, kill switch (`community_uploads`); CAPTCHA before launch | `rls_tests.sql` T7, `community_tests.sql` C4, C5 ✅ |
| D2 | Bandwidth | **D**enial of service / cost: scraping audio | T4 | Cached CDN egress, budget alerts, per-IP rate limits on functions | Phase 8 |
| E1 | Roles | **E**levation: user grants self admin or unbans self | T1 | No client writes to `user_roles`; `is_banned` excluded from column grant | `rls_tests.sql` T4 ✅ |
| E2 | Moderation | **E**levation: normal user calls moderation function | T1 | Role check inside SECURITY DEFINER function, `search_path = ''` | `rls_tests.sql` T5a ✅ |
| E3 | Direct inserts | **E**levation: client writes submissions bypassing upload checks | T1 | No INSERT grant on `submissions`; Edge Function only | `rls_tests.sql` T6 ✅ |
| E4 | Shared phone | **E**levation: child reaches adult account | T8 | Parent gate on profile switch and Settings | Phase 1 E2E |
| C1 | Child safety | Abusive or sexual audio reaches children | T2 | Children only see admin-approved audio; a `child_safety` report hides a clip instantly; 3 reports hide any clip | `rls_tests.sql` T8 ✅ |

✅ = covered by the passing Phase 0 RLS tests.

## 5. Secrets management

| Secret | Lives in | Never in |
|---|---|---|
| Supabase secret key (`sb_secret_…`) | Edge Function env, CI secret for migrations | App bundle, repo, admin web client |
| Supabase publishable key (`sb_publishable_…`) | App config (public by design) | — |
| Play upload key | EAS managed credentials + offline encrypted backup | Repo, laptops without disk encryption |
| AdMob app ID | App config (public by design) | — |
| SMTP / CAPTCHA secret | Supabase Auth settings | Repo |

Controls: `.env.example` only in git; gitleaks pre-commit + CI; key rotation documented in MAINTENANCE.md; a leaked secret key is rotated immediately (Supabase supports creating a new secret key, then deleting the old one).

## 6. Mobile controls checklist (MASVS v2.1 mapping, L1 target)

| MASVS group | Plan |
|---|---|
| STORAGE | SecureStore for tokens; nothing sensitive in SQLite for under-18s; Auto Backup exclusions |
| CRYPTO | Platform crypto only (Keystore, expo-crypto SHA-256); no custom crypto |
| AUTH | Server-side auth via Supabase; PKCE; session revocation; MFA for staff |
| NETWORK | TLS only; cleartext disabled; no pinning at launch (documented trade-off: pinning breaks easily with CDN changes; revisit in a later phase) |
| PLATFORM | Minimal permissions; prominent disclosure before mic; verified App Links; no exported components beyond launcher |
| CODE | API 36 target, in-app updates + server min-version (CODE-2), dependency scanning, input validation |
| RESILIENCE | Play Integrity for sensitive actions; R8 minification; no root blocking for learning |
| PRIVACY | Data minimization, no AAID for children, consent records, export/delete rights |

## 7. Incident response runbook (summary)

1. **Detect**: Supabase alerts, Sentry spikes, user reports, security@ inbox.
2. **Contain**: use the kill switches (`uploads_enabled`, `ads_enabled`, `force_update_min_version`, `emergency_notice`); rotate any exposed key; ban accounts.
3. **Assess**: what data, whose (children?), how many, since when. Preserve logs.
4. **Notify**: if personal data is breached and it risks people's rights, notify the Nigeria Data Protection Commission **within 72 hours** of becoming aware (NDPA s.40); inform affected users where required; notify Google if Play policy is affected.
5. **Recover**: patch, redeploy, restore from backup if needed (quarterly restore drill proves this works).
6. **Learn**: post-incident review, update this threat model and tests.

## 8. Responsible disclosure

Report vulnerabilities to `security@<project-domain>` (placeholder until D2 is decided). We acknowledge within 5 working days and don't take legal action against good-faith research that avoids user data and service disruption. No bug bounty at launch.

## 9. Phase 1 additions

**New controls**
- Parent gate: arithmetic in words, CSPRNG-generated (`expo-crypto`, rejection sampling), 3 attempts then 30 s lockout, 2-minute unlock window kept only in memory.
- Onboarding state (age band) kept in memory, never in route parameters, so links can't skip the age screen.
- `+native-intent.tsx`: links opened from outside the app can't reach inner screens (allow-list is empty until Phase 5 auth links).
- Gate `next` parameter checked against an allow-list.
- Content packs: SHA-256 + zod schema + version check before import; import is one exclusive transaction, so a failed import leaves old content intact.
- Android: Auto Backup off; 13 permissions blocked (incl. `com.google.android.gms.permission.AD_ID`); release builds have no cleartext.
- CI: actions pinned to commit SHAs, `persist-credentials: false`, read-only token, gitleaks, lint with `eslint-plugin-security` at zero warnings.

**Accepted risks (reviewed 2026-12-22)**
| Finding | Why accepted | Revisit |
|---|---|---|
| `npm audit`: moderate `glob`/`minimatch`, high `plist` (recursion in binary plist parser) | Build-time tools used by Expo's config plugins and CLI; not shipped in the app; inputs are our own files | Each Expo SDK update; CI fails on any *critical* runtime finding |
| Web build uses a non-exclusive SQLite transaction | Web is only used for local previews, never shipped | — |
| Parent gate can be passed by an older child who knows multiplication | Industry-standard "neutral" gate (Play Families); real protection is that minors have no accounts and no data leaves the phone | Phase 7 accessibility/i18n review |
