# StudyPulse — Progress Log

## Phase 1: Architecture & Complete Initial Build (Completed)
- **Commit `646af44`**: Initialized git repository and wrote `PLAN.md`, `BACKLOG.md`, and `PROGRESS.md`.
- **Commit `7ba3f49`**: Built all core offline engines (`js/utils.js`, `js/icons.js`, `js/sm2.js`, `js/gpa.js`, `js/attendance.js`, `js/planner.js`, `js/db.js`, `js/timer.js`, `js/charts.js`, `js/i18n.js`, `js/sample-data.js`) and generated PNG PWA icons (`192`, `512`, `maskable-512`) via `scripts/generate-icons.py`.
- **Commit `290b0ea`**: Built full responsive RTL-native Light/Dark CSS (`css/*.css`), all 8 interactive UI views (`js/views/*.js`), PWA shell (`index.html`, `manifest.webmanifest`, `sw.js`, `js/app.js`), and 17 passing unit tests (`node --test tests/*.test.mjs`).
- **Phone Viewport Smoke Test (`390x844`)**: Verified Service Worker registration, valid standalone manifest, zero console errors/warnings across all 12 routes in both EN-Light and AR-Dark, working sample data loader, flashcard flip/SM-2 rating, and global search. Spotted a minor horizontal overflow on `#dashboard` to track in Phase 2.

---

## Phase 2: Continuous Audit & Improvement Loops
- **Iteration 1 — Scheduling Logic & Mobile Overflow (Completed)**:
  - Fixed all 14 ranked scheduling issues (`SCH-01`..`SCH-14`) plus mobile `#dashboard` horizontal overflow (`DES-01`):
    - Added interval merging in `planner.js` to prevent duplicate simultaneous sessions from overlapping free windows (`SCH-01`) and fixed `NaN` fallback bug in `normalizeAvailability` (`SCH-02`).
    - Added EDF slack protection so tight deadlines are never starved by distant exams, multi-day spaced pacing, course-level interleaving, exam hall blockouts, and past-time exam skipping (`SCH-07`, `SCH-08`).
    - Preserved `rescheduledFrom` badges across subsequent regenerations until completed, fixed today's missed sessions display/counting, and added Manual Study Session creation UI + stale-plan banner + timetable conflict badges (`SCH-05`, `SCH-06`, `SCH-09`, `SCH-10`).
    - Fixed local-vs-UTC midnight date attribution across Dashboard, Focus, Charts, and Heatmap (`SCH-04`), fixed `formatCountdown` `:00` bug (`SCH-11`), fixed uncapped pending task KPI (`SCH-12`), and eliminated all horizontal overflow on `390x844` phone viewport (`DES-01`).
  - Added 6 new regression tests (23/23 passing) and verified zero console errors and zero horizontal overflow across all 12 routes in EN-Light & AR-Dark.
- **Iteration 2 — Data Loss, Storage Durability & SW Integrity (Completed)**:
  - Fixed all 14 ranked data-safety issues (`DAT-01`..`DAT-14`):
    - Replaced multi-transaction loops with single atomic IndexedDB transactions (`replaceAllData`, `deleteCourseTransaction`, `deleteTaskTransaction`, `completeStudySessionTransaction`, `putMany` for GPA saves) (`DAT-01`, `DAT-05`, `DAT-08`, `DAT-12`).
    - Hardened `validateBackupPayload()` against array `data`, unsupported schema versions, invalid key types, and non-array `tags`; added 15 MB file-size guard, safe default `merge` mode, and pre-import confirmation modal with record counts (`DAT-02`, `DAT-13`).
    - Added `navigator.storage.persist()` request, storage durability + `lastBackupAt` status banner in Settings, and `BroadcastChannel` cross-tab sync (`DAT-03`, `DAT-14`).
    - Hardened `sw.js` (`v1.1.0`) with strict HTTP 200 + `text/html` navigate caching guard, resilient precache, `event.waitUntil`, and 503 offline miss fallback (`DAT-04`, `DAT-09`).
    - Fixed `FocusTimerEngine` startup race (explicit `restore()` after DB load), sleep-capped countdown elapsed time, cross-tab `sessionUid` deduplication, and active-timer discard guards (`DAT-06`, `DAT-07`, `DAT-10`).
    - Added modal dirty-form confirmation, drag-select backdrop fix, GPA grading scale draft preservation across re-renders, and delete confirmations on sessions/logs/attendance (`DAT-11`, `DAT-12`).
  - Expanded tests to 25/25 passing and verified on `390x844` phone screen with 0 errors and 0 overflow.
- **Iteration 3 — Edge Cases & Usability (Completed)**:
  - Fixed all 8 ranked usability & bilingual edge-case issues (`UX-01`..`UX-08`):
    - Eliminated Notes search focus-loss bug via targeted `#notes-grid-slot` updates (`UX-01`).
    - Localized every remaining English label/placeholder in Arabic RTL (`creditsShort`, `manualTag`, `cardsRemaining`, `easeShort`, `creditsCol`, form placeholders, compact durations) and added `dir="auto"` on user-authored bidirectional Arabic/English content (`UX-02`, `UX-05`).
    - Added mobile Markdown Quick Formatting Toolbar (`H2`, `B`, `I`, `☑`, `•`, `</>`, `❝`) and Full Note Reader modal with Copy-to-Clipboard (`UX-03`).
    - Added 1-tap Undo last rating (`Z` shortcut + button) and Shuffle deck review in Flashcards (`UX-04`).
    - Made Course card badges clickable shortcuts to filtered Tasks/Flashcards/Notes/Attendance, surfaced task-inferred grades in GPA table, added Weekly Timetable Week Overview toggle, added quick `+30m` progress button on tasks, and enabled `Enter` to open top hit in Global Search (`UX-06`, `UX-07`, `UX-08`).
  - Bumped SW cache to `v1.2.0`; verified 25/25 unit tests + phone viewport (`390x844`) checks across all 12 routes with 0 errors and 0 overflow.
- **Iteration 4 — Accessibility (WCAG AA), Design Polish & Speed (Completed)**:
  - Fixed all 7 ranked accessibility, RTL design & speed issues (`A11Y-01`..`A11Y-05`, `DES-02`, `SPD-01`):
    - Added descriptive `aria-label`s to all icon-only Focus/Done/Check-in/Delete buttons (0 unlabeled buttons across all 12 views) (`A11Y-01`).
    - Implemented WCAG 2.1 AA modal focus trap (`Tab`/`Shift+Tab`) & initial focus management (`A11Y-02`).
    - Upgraded mobile touch targets across `.task-check-btn` (`38x38px`), `.btn-sm` (`min 38x38px`), `.icon-btn-sm` (`38x38px`), and `.timer-pill` (`38px`) — reducing undersized buttons from 193 to **0** on 390px phone viewport (`A11Y-03`).
    - Added skip-to-main-content link, converted clickable dashboard stat cards to native `<button>` elements, added `aria-pressed` to color swatches, and tightened Light-mode `--warning`/`--accent`/`--success`/`--danger` contrast ratios to WCAG AA (`A11Y-04`, `A11Y-05`).
    - Fixed `.md-quote` physical border-radius to logical `border-start-end-radius`/`border-end-end-radius` for perfect RTL symmetry, added debounced `ResizeObserver` chart redraw with clean teardown, and added reduced-motion-safe view transitions (`DES-02`, `SPD-01`).
  - Bumped SW cache to `v1.3.0`; verified 0 unlabeled buttons, 0 small touch targets, 0 overflow, 0 console errors on `390x844` phone screen.
- **Iteration 5 — Comprehensive Tests, SW/Manifest Integrity & Workflow Polish (Completed)**:
  - Fixed all 5 items (`TST-01`..`TST-05`):
    - Added `tests/i18n-integrity.test.mjs` verifying 100% EN/AR dictionary key parity, `{var}` placeholder matching, and zero undefined `t()` calls across `js/`.
    - Added `tests/sw-manifest.test.mjs` verifying `sw.js` precaches 100% of app CSS/JS/icon files and `manifest.webmanifest` icons exist and satisfy Android standalone PWA criteria.
    - Added `tests/stress-search-sample.test.mjs` covering EN/AR `buildSampleSemester` referential integrity, bilingual `searchAllEntities`, `computeStudyStreak`, weighted `computeCourseTaskPercentage`, and a 40-task/8-course semester stress test (runs in 11ms).
    - Connected Notes → Flashcards with a 1-tap "Make Flashcard" action inside the Note Reader modal pre-filling course, deck, question, and answer.
    - Verified Backup Export → Clear → Import full IndexedDB round-trip and 32-file SW cache (`studypulse-v1.4.0`) live on `390x844` phone screen; 34/34 unit tests passing.
- **Iteration 6 — Visual Design Pixel Audit on 390×844 Phone Viewport (Completed)**:
  - Fixed all 5 visual issues spotted in live phone screenshots (`DES-03`..`DES-07`):
    - Added global `[hidden] { display: none !important }` so idle `#header-timer-pill` never shows or truncates header titles (`DES-03`).
    - Aligned `<button class="stat-card">` with `align-items: flex-start` and replaced raw ISO dates with localized weekday/month dates on Dashboard (`DES-04`).
    - Redesigned mobile `.subtab-btn` to stacked icon-over-label pills so all 4 Insights tabs (`Progress`, `GPA`, `Attendance`, `Settings`) are 100% simultaneously visible on 390px phones (`DES-05`).
    - Localized Weekly Study Chart Y-axis tick units (`س`/`د` in Arabic) and surfaced Android PWA Install icon in top header when installable (`DES-06`, `DES-07`).
  - Visually verified updated AR-Dark screenshots on `390x844`; 34/34 unit tests passing.
- **Iteration 7 — University Student Workflows, Live Exam Countdowns & PWA Polish (Completed)**:
  - Fixed all 6 items (`EDG-01`..`EDG-06`): attendance past-date logging modal with excuse notes, unobtrusive offline status pill in the header, flashcard Bulk Quick-Add (`Question :: Answer` / Tab-separated, atomic batch save), live ticking Next Exam Countdown spotlight card on Dashboard with Study CTA, task Sort selector (Due Date / Priority / Difficulty), and Screen Wake Lock while the Focus Timer runs plus 25/45/50/60m custom-duration presets.
  - Final audit (2026-12-14): `node --check` clean on every JS file, 35/35 unit tests passing, jsdom + fake-indexeddb runtime harness drove boot, sample-semester load, all 12 views, exam countdown, task sort, bulk flashcard add, attendance past-date save, and EN→AR RTL switch with 0 errors; all served assets HTTP 200. SW cache bumped to `studypulse-v1.7.0`.
