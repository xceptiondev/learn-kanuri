# Phase 7 — ready for real users (part 1)

## Privacy policy, terms and account deletion (public pages)
- Plain-language drafts in `admin/src/legal/` (privacy, terms, delete-account), built with the staff website and published on GitHub Pages:
  - `https://xceptiondev.github.io/learn-kanuri/privacy.html`
  - `https://xceptiondev.github.io/learn-kanuri/terms.html`
  - `https://xceptiondev.github.io/learn-kanuri/delete-account.html` ← the URL Google Play asks for ("account deletion" in the Data safety form)
- The owner's details come from `admin/legal.json` (who is responsible, contact email, effective date). Until filled, the pages show highlighted "to be filled" notes and the build prints a warning.
- The pages describe what the code actually does (accounts adults only, what is synced, recordings reviewed then published, EU storage, deletion cascade, no ads in this version). **Update them before adding ads (Phase 8) or any new data use.** In effect from 2 January 2027 (run by Umar Muhammad Mukhtar, contact learnkanuri@gmail.com). Still to do before launch: a lawyer's review against the NDPA, and Supabase's DPA.
- Linked from the app: Settings → About (privacy, terms, how to delete), the account sign-up notice, and the contributor agreement.

## Daily practice reminder
- Settings (behind the parent gate) → Daily reminder: off by default; times 07:00, 12:00, 16:00, 19:00, 21:00.
- A local notification scheduled on the phone (`expo-notifications`); no server and no push service, no data leaves the phone.
- The notification permission (Android 13+) is asked only when the reminder is turned on; if refused, the setting stays off and says how to allow it.

## Staff website: Published clips
- New tab listing published community clips (newest 200, filter by word id) with *Remove for good* — for test clips or anything found without a report. Migration 0006, test P2.
- Staff accounts can now be deleted without breaking the audit log: their entries stay, with the actor left blank.

## Accessibility check
See `docs/ACCESSIBILITY.md`.
