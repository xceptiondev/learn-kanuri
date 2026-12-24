# Phase 3 — Lessons, quizzes, XP, streaks, spaced review

## What's built

| Area | Where | Notes |
|---|---|---|
| Course | `src/learning/course.ts` | Built from the content on the phone: one unit per category (template order), lessons of up to 5 items (a short tail joins the last lesson). Kids: words only. Each lesson opens when the one before it is passed (≥ 60 %). |
| Exercises | `src/learning/exercises.ts` | Meaning (see Kanuri → pick meaning), Kanuri (see meaning → pick Kanuri), Listen (needs a recording), Type it (special letters optional; adults, real Kanuri), Word order (phrases of 3+ words; adults, real Kanuri), Fill the gap (needs an example sentence containing the word). Kids: three big choices, choice types only. Real Kanuri is only offered beside real Kanuri, and no two options share a meaning. |
| Lesson | `src/app/lesson/[id].tsx` | Meet the words (cards with Listen) → practice → result (stars, XP, practise again). Answers are saved as they're checked. |
| Review | `src/app/review.tsx` | Leitner boxes (`src/learning/srs.ts`): 0, 1, 2, 4, 7, 15, 30 days; wrong → back to today. Up to 10 words per review. |
| XP, streak, level, badges | `src/learning/rewards.ts`, `progress.ts` | 10 XP per right answer, +20 for passing a lesson. Streak = days in a row with learning (kept until the end of the next day). Levels at 50, 150, 300, 500, 800 … XP. Six badges, worked out from progress (nothing extra stored). |
| Screens | Learn tab (`LessonMap`), Home (real streak / XP / words, review card, next lesson), Profile (level, badges), Kids → Play (`kids/learn.tsx`) | Kids see no levels or XP numbers. |

Schema v3 (`progress`, `lesson_progress`, `activity`) — per learner, on the phone only, deleted with the learner (tested).

## Sample content

Until reviewers approve real words, lessons show **"Sample K0001"** where the Kanuri will be, plus a notice. That lets the whole flow be tested without ever showing invented Kanuri. Typing, word order and fill-the-gap switch on by themselves once real Kanuri (and examples) arrive.

## Not built yet (with reason)

- **Picture match** — no pictures in the content yet. Needs an image column in the template and licensed/own illustrations.
- **Speak and compare** — needs the microphone. Decision needed from the owner (privacy, children, Play disclosure); useful only once native recordings exist. Spec: recordings stay on the phone and are deleted after the exercise.
- **Progress sync between phones** — Phase 5 (accounts).

## Tests

`learning.test.ts` (scheduling, rewards, course, exercises, DB) and `phase3.test.tsx` (full lesson through the real navigator, unlock, fail and retry, home stats, review, kids) — 120 tests in total.
