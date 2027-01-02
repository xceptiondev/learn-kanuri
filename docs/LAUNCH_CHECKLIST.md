# Before launch — owner's checklist

Things that can't be done yet or need the owner. Tick them off as they're done.

## Needs a domain
- [ ] **Buy a domain** (e.g. learnkanuri.com or learnkanuri.ng).
- [ ] **Custom SMTP in Supabase**: sign up with an email-sending service (e.g. Brevo or Resend), verify the domain there (DNS records), then Supabase → Authentication → Emails → SMTP Settings → Enable custom SMTP. Sender like `no-reply@<domain>`. The SMTP password goes only into Supabase.
- [ ] **Show the sign-in code in emails**: Supabase → Authentication → Emails → *Magic Link* and *Confirm signup* templates. Since June 2026 free projects can only edit these after custom SMTP is on. Suggested body:
  ```html
  <h2>Your Learn Kanuri sign-in code</h2>
  <p>Enter this code in the app:</p>
  <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
  <p>If you didn't ask for this, you can ignore this email.</p>
  ```
  Until then, sign in by pasting the email's *Log In* link into the app (Account and sync → "No code in the email?").
- [x] Web pages for privacy, terms and account deletion (Phase 7, GitHub Pages).
- [x] Fill in `admin/legal.json`: Umar Muhammad Mukhtar, learnkanuri@gmail.com, in effect from 2 January 2027.
- [ ] Have the privacy policy and terms reviewed by a lawyer (NDPA).
- [ ] Optionally move the pages to your own domain and set `EXPO_PUBLIC_LEGAL_URL` in the build.

## Supabase
- [ ] Pro plan before launch (free projects pause after 7 days idle).
- [ ] Sign Supabase's DPA; record the Europe transfer in the privacy policy (see DPIA).
- [ ] CAPTCHA on sign-in (hCaptcha or Cloudflare Turnstile).

## Content and people
- [ ] Real Kanuri content and recordings via the reviewers' sheet.
- [ ] Hausa translator for the app's Hausa strings.
- [ ] Contributor agreements signed by reviewers and speakers.
- [ ] Protect the `main` branch; delete old branches.
