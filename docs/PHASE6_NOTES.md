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
