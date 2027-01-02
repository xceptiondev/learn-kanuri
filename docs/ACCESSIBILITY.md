# Accessibility check (Phase 7)

## Automated / code review
- **Screen reader (TalkBack)**: every pressable element has a role and a spoken label (scanned all screens; two new links fixed). Switches, radio groups and checkboxes announce their state. Status messages use live regions.
- **Text size**: body text follows the phone's font size up to 2×; headings and labels up to 1.4–1.6× so layouts don't break.
- **Colour contrast** (WCAG 2.2): all text/background pairs pass 4.5:1 (lowest: muted text on light cards 7.1:1; white on red buttons 6.0:1). The light-mode gold used for state icons (selected language, saved star, reminder bell) was only 2.1:1 and is now a deeper gold at 4.1:1.
- **Touch targets**: buttons, rows, chips and checkboxes are at least 44–48 dp tall; small icons have extra tap area.

## To check by hand on a phone (TalkBack on)
1. Settings → Accessibility → TalkBack on. Swipe through Home, a word page, a lesson, a story, Account and sync, Record.
2. Every item should be read with a sensible name; no "unlabelled button".
3. Phone font size to largest: no text cut off on Home, word page, lesson, Settings.
4. Dark and light mode: everything readable.
