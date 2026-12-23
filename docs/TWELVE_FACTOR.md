# Twelve-Factor review — Learn Kanuri

Source: <https://12factor.net> (text last revised 2017). The method was open-sourced in November 2024 and a community revision is under way on the `next` branch of <https://github.com/twelve-factor/twelve-factor>; telemetry/observability is one of the areas expected to change. Re-check this file when that revision is published.

Twelve-Factor was written for server apps. Learn Kanuri is mainly an offline phone app with a Supabase backend from Phase 3. So some factors apply to the app, some only to the backend, and two hardly apply until we run our own server.

Status: ✅ in place · 🔧 added in this change · 📌 to do in a later phase

| # | Factor | How it applies here | Status |
|---|---|---|---|
| I | One codebase, many deploys | One repo (`xceptiondev/learn-kanuri`); preview APKs and Play builds come from the same commits. Every APK name carries its commit (e.g. `learn-kanuri-preview-cd11988.apk`). | ✅ |
| II | Declare and isolate dependencies | `package-lock.json` + `npm ci`; Expo-managed versions via `expo install`; icon library pinned; Dependabot kept off Expo packages; CI audit. Build tools (Node 22, Java 17) declared in the workflows. | ✅ |
| III | Config in the environment | `src/config.ts` reads `EXPO_PUBLIC_*` values from EAS profiles / CI / local `.env`, validates them with zod and **refuses a server secret in a public variable**. `.env.example` documents them. CI fails if a server secret appears in the built bundle. Gitleaks scans the history. | 🔧 |
| IV | Backing services as attached resources | Supabase (Phase 3), AdMob, crash reporting: each reached only through a URL/key from config, so dev and production projects can be swapped without code changes. Keep a separate Supabase dev project. | 📌 Phase 3 |
| V | Separate build, release, run | Build = CI APK/AAB from a commit; release = build + profile config, version code auto-incremented by EAS; never patch a release by hand. Later: OTA updates through EAS Update channels with a fixed `runtimeVersion` policy, tagged releases, and a rehearsed rollback. | ✅ / 📌 |
| VI | Stateless processes | The phone keeps the learner's state in SQLite (that is the client's job). Server side: Edge Functions must keep no state in memory; everything durable goes to Postgres. | 📌 Phase 3 |
| VII | Port binding | Not applicable — Supabase hosts the HTTP layer. Applies only if we ever run our own API. | — |
| VIII | Scale out with processes | Not applicable now — Supabase scales the backend. | — |
| IX | Disposability | Phone version: Android can kill the app at any moment. Save progress the instant it happens (transactions), resume fast, and make the future sync queue idempotent and retryable so a half-finished sync is never harmful. Opening screen stays short (~2 s) and never waits on the network. | ✅ / 📌 Phase 2–3 |
| X | Dev/prod parity | Preview APKs are release builds with the same code path as Play builds. Gap: RLS tests run against a Postgres stub; move to the Supabase CLI local stack (same Postgres version as production) in CI. Same migrations in every environment. | ✅ / 📌 Phase 3 |
| XI | Logs as event streams | Lint blocks `console.log` (only `warn`/`error`); no personal data in logs. Later: crash and performance events to one service, with no personal data, consent where needed, and nothing collected from child profiles beyond what the DPIA allows. | ✅ / 📌 before launch |
| XII | Admin tasks as one-off processes | Content pack build (`content/tools/build-pack.mjs`), DB migrations (`supabase/migrations`) and RLS tests are scripts in the repo. Rule: no schema or data changes by hand in the Supabase dashboard — always a migration through CI. | ✅ / 📌 Phase 3 |

## Decision needed (not done)

**Separate app IDs for test and store builds.** With an `app.config.ts` reading `APP_VARIANT`, preview builds could install as `ng.learnkanuri.app.preview` beside the Play version, with their own name and icon badge. Changing it means the current test app and a new one would sit side by side once, so it waits for the owner's go-ahead and for the final package name.
