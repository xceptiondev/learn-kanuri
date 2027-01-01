# Phase 6 — community recordings, reporting and admin

Phase 6 comes in two parts. **6a** (this note) is the server rules and the app.
**6b** adds the admin website and the workflow that cleans and publishes approved clips.

## 6a: what people can do
- **Listen** (adults and teens, online): approved community recordings appear under the app's own recording on a word's page, with the credit name the contributor chose ("Recorded by …") or "Community recording n". Kids mode never shows community audio.
- **Hide** a recording on this phone (no account needed).
- **Report** a recording (signed-in adults): wrong word, offensive, sexual, not safe for children, spam, other. A "not safe for children" report hides it from everyone at once; three reports from different people hide it until a reviewer looks.
- **Stop hearing someone** (signed-in adults): hides all of that contributor's recordings for you. The app never learns who they are.
- **Record a word** (signed-in adults): contributor agreement (once) with an optional credit name → record up to 10 s → listen back → send for review. Only words whose Kanuri has been checked can be recorded; staff can also record unchecked words for testing.

## Server rules (supabase/migrations/0003, tests C1–C7)
- Raw recordings go to the **private** `submissions` bucket, only into the uploader's own folder (`<user id>/<random id>.m4a`), only AAC/M4A, at most 1 MB. Uploaders can't read, replace or delete files; listeners can't reach them at all.
- `submit_recording()` files a pending submission only for the uploader's own existing file. Direct inserts are refused.
- Limits: adult account, not banned, contributor agreement accepted, uploads switched on (`app_config.community_uploads`, the off switch), account at least 24 h old (staff exempt so they can test), at most 25 uploads and 20 submissions a day.
- Listeners can read approved, unhidden clips and the credit name only — never the contributor's account id. Blocks are applied on the server.
- Contributors can see their submissions' status, not reviewers' notes.
- **Deleting an account removes that person's recordings too** (rows at once; files queued in `storage_cleanup` for the 6b workflow, which holds the secret key).

## Privacy and Play
- The app now asks for the **microphone** (`RECORD_AUDIO`), only when the person taps *Start recording*, with an explanation. No background recording.
- Play Console Data safety must declare **Audio → Voice or sound recordings**: collected, optional, for app functionality, shared publicly only after review; deletable with the account.
- Voice is personal data: covered in the DPIA update below. The contributor agreement (`contributor-2026-12`) is a plain-language draft and should be reviewed with the privacy policy and terms in Phase 7.

## Testing on a phone
Recording needs an account. Until SMTP is set up, sign in by pasting the email's Log In link. A new account must wait 24 hours before recording unless it has a staff role (added in 6b). No community recordings exist until 6b publishes approved ones.

## 6b: staff website and publishing

### Staff website (`admin/`, GitHub Pages)
- Sign-in: email + password, then a 6-digit code from an authenticator app (set up on first sign-in by scanning a QR code). The session lasts only while the browser tab is open and ends after 30 minutes idle.
- **Review queue**: listen (5-minute private links), see the word it should be, approve or reject with a private note, ban the contributor.
- **Reports**: child-safety reports first; restore, keep hidden, or remove for good; ban.
- **Settings**: pause or resume community recording for everyone.
- **Audit log**: every staff action, read-only.
- The page holds only public values. Every action is a database function that checks the staff role **and** the authenticator sign-in (`aal2`) and writes the audit row (migration 0004, tests M1–M6). A stolen staff password alone can do nothing. Strict Content-Security-Policy, no third-party scripts, nothing written with innerHTML, not indexed by search engines.

### Publishing (`tools/publish-clips/`, workflow every 15 minutes)
Approved recordings are downloaded, checked with ffprobe (one audio stream, 0.2–15 s), re-encoded to mono AAC with all metadata removed, uploaded to the public `audio` bucket, listed in `audio_clips`, and the raw upload is deleted. Files that fail the check are rejected automatically. The same run deletes queued files (rejected uploads, removed clips, deleted accounts' recordings). Logs show counts only.

### Owner's setup (once)
1. **Apply the new database rules**: Actions → *Supabase database migrations* → dry run, then *apply* (adds 0003 and 0004).
2. **Make a staff account**: Supabase → Authentication → Users → *Add user* → *Create new user*: your staff email, a strong password, tick *Auto Confirm User*.
3. **Give it the admin role**: Supabase → SQL Editor → run (with your staff email):
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'your-staff-email@example.com';
   ```
   To let your app account record straight away for testing (skipping the 24-hour wait), you can also give that account `'moderator'` the same way.
4. **Turn on the website**: GitHub repo → Settings → Pages → Source: *GitHub Actions*. Then Actions → *Staff website (GitHub Pages)* → Run workflow. The site is at `https://xceptiondev.github.io/learn-kanuri/`.
5. **Let the publisher work**: Supabase → Project Settings → API Keys → *Secret keys* → create one and copy it straight into a GitHub repository secret named `SUPABASE_SECRET_KEY`. Never paste it anywhere else.

### Note: table access for the publisher
The project was created with "Grant API access to new tables automatically" off, so even the secret key's role (service_role) gets no table access unless a migration grants it. Migration 0005 grants the publisher exactly what it uses (test P1). Any future server job that uses the secret key needs its own grants the same way.

GitHub runs scheduled workflows late when it is busy (often hours apart), so to publish straight after approving, run *Publish community recordings* by hand from the Actions tab.
