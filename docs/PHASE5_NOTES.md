# Phase 5 — optional adult accounts and sync

## What it does
- **Accounts are optional and for adults (18+) only.** The Account screen (Profile tab → *Account and sync*) appears only for adult learners and only in builds with a backend configured. Kids and teen profiles never see it; their progress never leaves the phone.
- **Sign-in with an emailed code** (Supabase email OTP). No passwords. Before sending a code the person ticks "I am 18 or older" and agrees to the in-app notice of what the account keeps and where (Europe).
- **Two-way sync** of one learner's progress: lessons, review state (Leitner boxes), saved words (including removals), daily points and story position. It runs when the app opens or returns to the screen (at most every 5 minutes) and from *Sync now*. Offline or server errors leave progress safe on the phone.
- **Download my data**: one JSON file with everything on the phone and in the account (shared through Android's share sheet).
- **Sign out on this phone** and **Delete my account** (calls `delete_my_account()`; the login and every account row are deleted at once by database cascade; progress on the phone stays).

## Merge rules (no progress is ever lost)
| Data | Rule |
|---|---|
| Lessons | most stars, best score, latest completion |
| Review state | the copy practised most recently wins (tie: higher box) |
| Saved words | the latest save or removal wins (tie: saved) |
| Daily points | the higher figure for each day |
| Stories | furthest line; first finish time |
Rules only ever keep the better or newer value, so any order of syncs from any number of phones ends in the same state. Rows the server rejects (odd ids, out-of-range values) are filtered on both sides.

## Security
- Session tokens live in the Android Keystore-backed secure store (`expo-secure-store`), split into chunks under the 2 KB limit; never in SQLite or plain files. Android backup is off.
- The app holds only the project URL and the **publishable** key (public by design). Every read and write is limited by row-level security to the person's own rows; the client cannot delete rows (removals are stored as `deleted = true`), and a per-user row cap blocks abuse.
- `delete_my_account()` is `security definer`, acts only on `auth.uid()`, and is not callable by anonymous users.
- Database tests: `scripts/test-rls.sh` (17 checks, incl. S1–S5 for sync and deletion) run in CI and again before every migration push.

## Setting up the live project (owner's steps)
1. **Secrets for the migration workflow** (GitHub → Settings → Secrets and variables → Actions → New repository secret):
   - `SUPABASE_ACCESS_TOKEN` — create at supabase.com → Account → Access Tokens.
   - `SUPABASE_DB_PASSWORD` — the database password chosen when the project was created.
2. **Run the migrations**: Actions → *Supabase database migrations* → Run workflow (dry run first, then again with *apply* ticked).
3. **Email template**: Supabase → Authentication → Emails → *Magic Link* and *Confirm signup*: make the message show the code `{{ .Token }}`. Free projects can only edit templates once custom SMTP is set up (needs a domain) — see `LAUNCH_CHECKLIST.md`. Meanwhile the app accepts the pasted *Log In* link from the standard email.
4. **Before launch**: custom SMTP (the built-in sender only emails project team members and is heavily rate-limited), Pro plan (free projects pause after 7 days idle), Supabase DPA, privacy policy and a web page for account deletion (Phase 7).

## Not done here / later
- Hausa strings for the account screens are empty (fallback to English) until the Hausa translator fills them.
- The in-app notice (`account-notice-2026-12`) stands in for the privacy policy and terms until Phase 7; a new version must be recorded when they are published.
- One account per phone at a time (linked to one adult learner).
- CAPTCHA on sign-in (Supabase supports hCaptcha / Cloudflare Turnstile) and Google sign-in: before launch.
