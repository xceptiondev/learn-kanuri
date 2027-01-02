# Phase 8 — speed and size

Ads are not part of this phase: the app ships without ads (decision, 2 January 2027). Adding them later needs an AdMob account, Google's Families policy, a consent screen and a privacy-policy update, done together.

## What changed
| Change | Effect |
| --- | --- |
| Icons imported one file each (`src/ui/icons.ts`), lint rule blocks whole-library imports | JavaScript bundle 6.4 MB → 4.1 MB (the icon library alone was 2.3 MB); faster start-up, less memory |
| R8 code shrinking and resource shrinking in release builds (`expo-build-properties`) | Smaller Java/Kotlin code and fewer unused resources |
| Native libraries compressed in the APK (`useLegacyPackaging`), ARM builds only | Much smaller APK download for sideloading; Google Play's App Bundle splits per phone anyway |
| Word rows memoised | Long lists redraw only the rows that change |

Already in place: search waits 150 ms after typing; results capped at 100; content loads into SQLite once.

## To check on a phone
R8 can break libraries that rely on reflection. Test every screen of the new build: sign-in and sync, recording and playback, community clips, the reminder, lessons, stories, the keyboard on text fields.
