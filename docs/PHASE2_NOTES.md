# Phase 2 — Dictionary, phrasebook, listening, saved words

## What's built

| Area | Where | Notes |
|---|---|---|
| Dictionary | `src/app/(main)/dictionary.tsx` | Search in Kanuri, English or Hausa. Special letters optional (ǝ→e, ɍ→r, ŋ→ng, Hausa ɓ ɗ ƙ ƴ), accents and case ignored (`src/content/search.ts`). Filters: All, Saved, category. Best matches first; at most 100 results shown. |
| Phrasebook | `src/app/(main)/phrases.tsx` | Phrases grouped by situation, in the template's category order. |
| Word page | `src/app/entry/[id].tsx` | Kanuri (+ Ajami), Listen, English, Hausa, example, learner tip, category / part of speech / dialect. Placeholders are never shown as Kanuri. |
| Listening | `src/audio/useListen.ts`, `src/ui/ListenButton.tsx` | Play-only (`expo-audio`). Without a recording the page says "Recording coming soon" instead of a dead button. Sound check in Settings → Script display test. |
| Saved words | `favourites` table, `src/content/entries.ts` | Per learner, on the phone only; deleted with the learner. Profile → Saved words. |
| Kids words | `src/app/kids/words.tsx` | Big cards; tap to see and hear. |
| Content import | `content/tools/import-sheet.mjs`, `lib/sheet.mjs`, `lib/pack-rules.mjs` | From the template's CSV: only `approved` rows, checked by a second person, no placeholders, known categories, no markup or direction-override characters, NFC text. Recordings `content/audio/<ID>.m4a`, max 1.5 MB, attached by ID. |
| Pack build | `content/tools/build-pack.mjs` | Validates, copies pack + recordings into the app, writes `manifest.ts` (SHA-256) and `src/audio/assets.ts`. |

Schema v2 (`src/db/schema.ts`) adds entry fields, `search_text` and `favourites`. Existing installs upgrade in place; learners are kept (tested).

## Content workflow

1. Reviewers fill the **Learn Kanuri content template** (Sheet) and record audio per its Recording guide.
2. Download "Words and phrases" as CSV; put recordings in `content/audio/`.
3. `node content/tools/import-sheet.mjs <file.csv>` → `content/seed/pack-v<N>.json` (refuses the whole batch with a list of problems if anything is wrong).
4. `node content/tools/build-pack.mjs content/seed/pack-v<N>.json`, update `build:pack` in `apps/mobile/package.json`, open a PR. CI checks the manifest matches.

## Security and privacy

- Audio: `expo-audio` configured play-only (`recordAudioAndroid: false`, no iOS microphone text, `enableBackgroundPlayback: false`). Generated manifest keeps only INTERNET, MODIFY_AUDIO_SETTINGS (normal, no prompt) and VIBRATE; RECORD_AUDIO stays in `blockedPermissions`.
- Search: the learner's words only reach SQL as bound LIKE patterns with wildcards escaped (tested).
- Saved words never leave the phone; no new data collected.

## Deferred (with reason)

- **Downloading new content over the air** needs a host and signed packs → Phase 3 with the Supabase backend. Until then, new words ship in app updates; the bundled pack is checksum-verified on install.
- **Slow playback** needs real recordings to tune → after the first recordings arrive.
- Lessons, stories and proverbs → later phases.

## Check on a real phone (every test build)

1. Back retraces your steps; Back on Home closes the app; reopening shows the logo screen.
2. Settings → Script display test → Sound check plays a beep.
3. Dictionary: search "wat" finds water; star a word; Profile → Saved words shows it.
