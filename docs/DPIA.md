# Data Protection Impact Assessment (DRAFT)

> Draft prepared by the development team for review by a qualified data-protection professional or DPO.
> Not legal advice. Framework: Nigeria Data Protection Act 2023 (NDPA) and the GAID 2025, with Google Play Families and User Data policies.

## 1. Why a DPIA is needed
The app serves children (Kids mode under 13, Teen mode 13–17), handles voice recordings, and may host data outside Nigeria. Under the GAID, processing that involves children as vulnerable data subjects is high-risk and calls for a DPIA.

## 2. Controller
- Controller: [Name of person or organization publishing the app] (Decision D1)
- Contact / DPO: [to be appointed or named]
- Processors: Supabase (database, auth, storage), Sentry (crash diagnostics), Google (Play, AdMob when enabled), email (SMTP) provider [TBD]

## 3. Description of processing

| Activity | Data subjects | Data | Lawful basis (proposed) | Notes |
|---|---|---|---|---|
| Learning on device | Everyone | Age band, progress (device only) | Not transmitted, so outside controller processing | Exact age never stored |
| Account and sync | Adults (18+) | Email, user ID, progress | Contract (providing the service) | Optional feature |
| Community audio | Adults | Voice recording, optional display name | Consent | Separate optional consent for research reuse |
| Consent records | Adults | Consent type, version, timestamp | Legal obligation (accountability) | Append-only |
| Safety reports/blocks | Adults | Reporter ID, target clip, reason | Legitimate interest (user safety) | |
| Crash diagnostics | Teens/adults | Device model, OS, stack trace (scrubbed) | Legitimate interest | Disabled in Kids mode; no user ID for under-18s |
| Ads (when enabled) | Adults; teens non-personalized only | Ad requests; adults' consent state | Consent (adults, personalized); legitimate interest (contextual) | Never in Kids mode; no AAID for under-18s |

## 4. Necessity and proportionality
- **Data minimization**: children's use requires no personal data to leave the device. Accounts exist only for optional adult features.
- **Age**: only an age band is kept, on the device.
- **Purpose limitation**: voice recordings are used to publish pronunciations. Any research or dataset use needs a separate opt-in consent.
- **Retention**: see PHASE0_PLAN §5; to be confirmed with the reviewer.
- **Rights**: view, export, correct, withdraw consent and delete, in the app and through a web deletion page.

## 5. Cross-border transfers
Supabase, Sentry and Google may store data outside Nigeria. The hosting region and the transfer basis under the GAID must be documented before launch (Decision D4). **Reviewer: confirm whether approval or another safeguard is required.**

**Update (Phase 5, Dec 2026):** the Supabase project was created in a **Europe** region (Supabase offers no African region). Adult account data is therefore transferred from Nigeria to the EU: email address, sign-in records, and learning progress (lessons, review state, saved words, daily points, story position) — see `supabase/migrations/0002_sync_on_device.sql`. No nickname, age, device identifiers or under-18 data is sent. The EU is not yet confirmed as an adequate destination under the NDPA/GAID, so before launch: (a) record the transfer basis (consent at sign-up is in place via `consent_records`, document version `account-notice-2026-12`; a contractual safeguard with Supabase — their DPA — should be added), (b) sign Supabase's DPA, (c) state the transfer in the privacy policy (Phase 7).

## 6. Risks and mitigations

| Risk | Likelihood | Severity | Mitigation | Residual |
|---|---|---|---|---|
| A child creates an account by lying about age | Medium | High | Neutral age screen; adult attestation at sign-up; account features offer little reason to lie | Medium — **reviewer to assess whether self-declaration meets NDPA s.31 age-verification duty** |
| Child exposed to abusive community audio | Low | High | Children see only admin-approved audio; instant hide on child-safety report; moderation SLA | Low |
| Voice data reused beyond stated purpose | Low | Medium | Separate research consent, withdrawable; consent log | Low |
| Account takeover leads to abusive uploads | Low | Medium | Passwordless auth, CAPTCHA, rate limits, account-age limits, bans | Low |
| Data breach at processor | Low | Medium | Minimal data held; encryption in transit and at rest; 72-hour NDPC notification runbook | Low |
| Ads show culturally inappropriate content | Medium | Medium | Ads off by default; sensitive categories blocked; G rating; never in Kids mode | Low |

## 7. Open questions for the reviewer
1. Is a self-declared age band, with no personal data collected from under-18s, sufficient under NDPA s.31?
2. Does the planned hosting region require NDPC approval for cross-border transfer, or is another safeguard enough?
3. Is the controller a "data controller of major importance" requiring registration (depends on user volume)?
4. Confirm retention periods for consent records, reports and rejected recordings.
5. Confirm lawful bases in §3.

## 8. Sign-off
| Role | Name | Date | Decision |
|---|---|---|---|
| Controller | | | |
| DPO / legal reviewer | | | |


## Update — Phase 6 (community recordings), Dec 2026
- **What is collected**: voice recordings of single words from adults (18+) with an account who choose to record; an optional credit name. Children and teens cannot record; Kids mode does not play community audio.
- **Why**: to publish pronunciations in the app (purpose limitation unchanged; no research use without separate opt-in).
- **Who can hear it**: reviewers first (private storage); everyone in the app only after approval and cleaning (re-encoding strips metadata).
- **Retention and erasure**: raw recordings are kept until reviewed (rejected ones should be deleted by the 6b workflow); deleting the account deletes the person's submissions and published clips.
- **Risks and controls**: abusive or identifying audio (review before publishing, report/hide, instant child-safety hide, bans, daily limits, off switch); re-identification of contributors (account ids never exposed to listeners; credit only if chosen).
