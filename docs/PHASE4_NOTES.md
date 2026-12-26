# Phase 4 — Proverbs and stories with read-along

## What's built

| Area | Where | Notes |
|---|---|---|
| Proverbs | `src/app/proverbs.tsx` | Kanuri, word-for-word English, and its meaning (the template's "Note for learners"). Listen; tap for the full page, where the note is labelled "Meaning". Proverbs are entries of kind `proverb` (category optional). |
| Stories | `src/app/stories.tsx`, `src/ui/stories/StoryList.tsx` | Cards with progress (line *n* of *m*, Finished). Kids see `kids` stories only (`src/app/kids/stories.tsx`, Stories tile on the kids home). |
| Read-along | `src/app/story/[id].tsx`, `src/audio/useReadAlong.ts` | "Read along" plays line by line: a line's recording if it has one, otherwise the line stays lit for its reading time (about 0.45 s a word, 2.5–9 s). The current line is highlighted and scrolled into view. Tap a line to hear or follow just that one. Translation (English, plus Hausa when present) can be hidden. |
| Progress | `story_reads` (schema v4) | Last line reached per learner; "finished" stays once earned. +30 XP the first time a story is read to the end (counts towards the streak). New badge: First story. Deleted with the learner. |
| Content | `pack.stories` (`src/content/pack.ts`), schema v4 `stories` / `story_lines` | Imported in the same verified transaction as words. |
| Import | `content/tools/import-sheet.mjs <words.csv> [stories.csv]`, `lib/sheet.mjs` (`storiesFromSheet`) | Template's new **Stories** tab: one row per line. A story is imported only when every line is approved; line numbers must be 1…n with no gaps; checked by a second person; recordings `S001-01.m4a`… |
| Rules | `lib/pack-rules.mjs` | Story ids, levels, text checks (no markup or direction overrides, NFC), audio named `<story>-<NN>`, ≤ 1.5 MB. |

Sample pack v3: two sample proverbs and two sample stories (one for kids), all clearly marked — no invented Kanuri, and no invented "Kanuri" proverbs or stories in English either.

## Template changes (Learn Kanuri content template)

- **Words and phrases**: Type can now be `proverb`.
- New **Stories** tab (Story ID, Line, titles, Level, Kanuri, English, Hausa, Audio file (auto), Speaker, Source, Written by, Checked by, Status).
- How to fill: proverb guidance and a Stories section. Recording guide: one file per story line.

## Not built yet

- Word-by-word highlighting inside a line: needs timing data for each word in each recording (forced alignment). Line-by-line read-along works now; word timing can be added once real recordings exist.
- Slow playback: after the first real recordings.

## Tests

`phase4.test.tsx` (data, read-along with a recording and timed lines, first-time reward, translation toggle, sample safety, home tiles, proverbs, kids filter) and 4 new content-tool tests. 127 app tests + 10 content-tool tests.
