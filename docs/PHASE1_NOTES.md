# Phase 1 — Notes for Review

Scope (SPEC §19): navigation, design system, edge-to-edge and predictive back, onboarding with a neutral age screen, profiles and parent gate, offline SQLite with placeholder data.

## What was built

| Area | Where | Notes |
|---|---|---|
| App shell | `apps/mobile` | Expo SDK 58, React Native 0.88, TypeScript strict, Expo Router, NativeWind 4 |
| Android config | `app.json` | Package `ng.learnkanuri.app` (**placeholder: confirm before first Play upload, it can never change**), predictive back on, Auto Backup off, 13 permissions blocked incl. advertising ID |
| Design system | `src/ui/` | Sand/indigo/green tokens, 48dp+ touch targets, font scaling up to 2×, TalkBack roles/labels |
| Fonts | `src/app/_layout.tsx` | Noto Sans (3 weights) + Noto Naskh Arabic, imported per weight |
| Languages | `src/i18n/` | English complete; `ha.json` has every key **left empty for a human Hausa translator** (falls back to English). Nothing machine-translated |
| Onboarding | `src/app/onboarding/` | Welcome → neutral age → nickname + picture → (adults) choose mode |
| Profiles | `src/profiles/` | Up to 8 learners per phone, all data on device |
| Parent gate | `src/app/parent-gate.tsx` | "What is seven times eight?" in words; 3 wrong → 30 s lock; unlock lasts 2 min |
| Kids area | `src/app/(kids)/` | Big buttons, no links, no ads; only exit is the parent gate |
| Main tabs | `src/app/(main)/` | Home (Word of the day), Learn / Dictionary / Phrases (placeholders for Phases 2–3), Profile |
| Offline content | `src/content/`, `content/` | 17 placeholder entries; SHA-256 checked before import; tampered pack rejected |
| Link protection | `src/app/+native-intent.tsx` | Links from outside the app can't open inner screens |
| CI | `.github/workflows/ci.yml` | Types, lint (+security rules, zero warnings), tests, pack check, runtime audit, Android bundle, RLS tests, secret scan. Actions pinned to commit SHAs |
| Builds | `apps/mobile/eas.json` | `preview` (installable APK for testing) and `production` (.aab for Play) |

## How it was verified

| Check | Result |
|---|---|
| TypeScript (app + tests, separate configs) | Pass |
| ESLint incl. `eslint-plugin-security`, `--max-warnings 0` | Pass |
| Jest: 52 tests (logic, real SQLite via Node, screens) | 52/52 pass |
| Mutation checks: gate redirect allow-list removed; adult age moved to 16 | Both caught (2 failures each) |
| Android JS bundle (`expo export --platform android`) | Compiles, 5 MB Hermes bytecode |
| Generated Android manifest (`expo prebuild`) | targetSdk 36, minSdk 24, `allowBackup=false`, `enableOnBackInvokedCallback=true`, only INTERNET + VIBRATE remain, AD_ID removed, cleartext only in debug |
| Font glyph coverage (fontTools) | Noto Sans has ǝ Ǝ ŋ Ŋ ɍ Ɍ and tone marks; Naskh has extended Ajami letters (ٻ ڟ ڠ ݐ) |
| Full flow in a browser (web build, Android phone size) | Child profile → gate → add adult → main tabs → script test; 0 console errors; deep link to `/onboarding/mode` bounced to the age screen |
| Runtime dependency audit | No critical issues; see accepted risks in SECURITY.md §9 |

## Not yet verified (needs a real Android device)
- Behaviour on a physical phone: performance on the low-end benchmark, TalkBack, system font scaling, edge-to-edge with real system bars, predictive back animation.
- Maestro flow `apps/mobile/e2e/onboarding.yaml` (needs a device or emulator).
- 16 KB page-size check in Play Console's app bundle explorer (needs a production build uploaded to internal testing).

## Decisions taken in Phase 1 (change if you disagree)
1. **minSdk 24 (Android 7)**: the lowest current Expo supports.
2. **Auto Backup off**: children's progress is not copied to Google Drive. Trade-off: progress is lost if the phone is reset. Revisit in Phase 5 with opt-in sync for adults.
3. **Teens count as "child space"** for the parent gate (everyone under 18, per NDPA).
4. **Gate questions in English words** for now; a Hausa version needs the translator.
5. **Bundle size**: fonts limited to 4 files; `expo-router` itself pulls in a ~1 MB icon font (`expo-symbols`). Tracked as a size item.

## What you need to do to try it on your phone
1. Create a free account at expo.dev.
2. Tell me when it's ready; I'll link the project and start a `preview` build (you sign in yourself — never share the password in chat).
3. Install the APK from the link Expo gives you (Android will ask you to allow installs from that source for this one file).
