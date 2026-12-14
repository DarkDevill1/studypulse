# StudyPulse — Audit Backlog

Ranked issues discovered across Phase 2 continuous audits. Priorities: **P0 (Critical)**, **P1 (High)**, **P2 (Medium)**, **P3 (Low)**.

---

## Area 1: Scheduling Logic (Completed in Iteration 1)

| ID | Priority | Issue | Status |
|---|---|---|---|
| SCH-01 | **P0** | Overlapping free availability windows produce duplicate simultaneous study sessions (`js/planner.js`, `js/views/schedule.js`) | Done |
| SCH-02 | **P0** | `normalizeAvailability()` produces `NaN` when `breakMinutes`/`classBufferMinutes` omitted, truncating every day to 1 block (`js/planner.js`) | Done |
| SCH-03 | **P0** | Completing, deleting, or editing tasks leaves orphaned/stale future `studySessions` (`js/app.js`, `js/views/schedule.js`, `js/planner.js`) | Done |
| SCH-04 | **P0** | UTC vs Local date mismatch (`startedAt.slice(0,10)`) breaks daily focus totals, streaks, weekly charts & heatmap near midnight (`js/utils.js`, `js/charts.js`, `js/views/dashboard.js`, `js/views/focus.js`) | Done |
| SCH-05 | **P1** | Missed-session `rescheduledFrom` tags vanish on 2nd regeneration while `missedBoost` sticks forever (`js/planner.js`) | Done |
| SCH-06 | **P1** | Today's `missed` sessions remain actionable & unbadged in Auto Plan and double-count in charts/denominators (`js/views/schedule.js`, `js/views/dashboard.js`, `js/charts.js`) | Done |
| SCH-07 | **P1** | Greedy front-loading cramps multi-day exam prep & can starve tight deadlines (non-EDF slack check) (`js/planner.js`) | Done |
| SCH-08 | **P1** | Exam-day edge cases: past-time exams today emit false warnings; no exam-time blockout/prep buffer; inflated `daysLeft` when exam day has 0 usable minutes (`js/planner.js`) | Done |
| SCH-09 | **P1** | Timetable edits never flag study plan as outdated / show multi-conflict badges (`js/views/schedule.js`, `js/app.js`) | Done |
| SCH-10 | **P1** | Manual Study Session creation (`addManualSession`) wired in `planner.js` & `i18n.js` but missing from UI (`js/views/schedule.js`) | Done |
| SCH-11 | **P2** | `formatCountdown()` treats `:00` minutes as `:59` and `00:00` as `23:59` (`js/i18n.js`) | Done |
| SCH-12 | **P2** | Misleading missed-session banner copy, inaccurate reschedule toast, sample-data `nowTimeStr` omission, Dashboard KPI capped at 6 (`js/views/dashboard.js`, `js/sample-data.js`, `js/app.js`, `js/i18n.js`) | Done |
| SCH-13 | **P2** | Unlocalized timetable error & availability modal silently drops invalid windows (`js/views/schedule.js`, `js/i18n.js`) | Done |
| SCH-14 | **P3** | Persist capacity warnings, align 15m/25m dead zone, respect break buffer around manual sessions | Done |

---

## Area 2: Data Loss, Storage Durability & SW Integrity (Completed in Iteration 2)

| ID | Priority | Issue | Status |
|---|---|---|---|
| DAT-01 | **P0** | "Load Sample Semester" in Settings wipes user data with zero confirmation and 14 non-atomic transactions (`js/views/insights.js`, `js/app.js`, `js/db.js`) | Done |
| DAT-02 | **P0** | Backup import defaults to destructive `replace` with zero confirmation; `Array.isArray(payload.data)` passes validation and wipes DB (`js/db.js`, `js/views/insights.js`) | Done |
| DAT-03 | **P0** | Missing `navigator.storage.persist()` request & storage durability / last-backup indicator (`js/db.js`, `js/app.js`, `js/views/insights.js`) | Done |
| DAT-04 | **P0** | SW `navigate` handler caches non-200/captive-portal responses into `./index.html`, bricking offline mode (`sw.js`) | Done |
| DAT-05 | **P1** | `deleteCourseCascade` leaves orphaned records across 6 stores + duplicate "General" chart slices (`js/app.js`, `js/db.js`, `js/charts.js`) | Done |
| DAT-06 | **P1** | Startup race: `FocusTimerEngine` runs `restore() -> finish()` before `refreshStateFromDB()` completes (`js/timer.js`, `js/app.js`) | Done |
| DAT-07 | **P1** | Uncapped elapsed time on reload/sleep logs 6h for a 25m Pomodoro (`js/timer.js`) | Done |
| DAT-08 | **P1** | Deleting a task leaves zombie planned sessions & dangling timer refs (`js/app.js`, `js/db.js`) | Done |
| DAT-09 | **P1** | SW stale JS/CSS/HTML mismatch & all-or-nothing `cache.addAll()` precache failure (`sw.js`) | Done |
| DAT-10 | **P1** | `importBackupData`, `clearAllData`, `loadSampleSemester` leave running timer & stale UI filters alive (`js/app.js`) | Done |
| DAT-11 | **P2** | No unsaved-edit confirmation on modals + drag-select mouseup closes modal (`js/app.js`) | Done |
| DAT-12 | **P2** | Unsaved GPA grading scale edits wiped on re-render; double-click duplicate `focusLogs`; unconfirmed 1-tap deletes (`js/views/insights.js`, `js/app.js`, `js/views/schedule.js`, `js/views/focus.js`) | Done |
| DAT-13 | **P2** | Backup schema version bounds, strict key type & field normalization (e.g. `tags`), file size guard, merge preserves settings (`js/db.js`, `js/views/insights.js`) | Done |
| DAT-14 | **P3** | IndexedDB `db.onclose`/`req.onblocked` recovery, centralized write error toast, cross-tab `BroadcastChannel` sync (`js/db.js`, `js/app.js`) | Done |

---

## Area 3: Mobile Layout & Design (Initial Observation — Full Audit Scheduled)

| ID | Priority | Issue | Status |
|---|---|---|---|
| DES-01 | **P1** | `#dashboard` 15–37px horizontal overflow on 390px phone viewport due to missing `min-width: 0` on `.grid-2 > *` and `.session-row` wrapping (`css/layout.css`, `css/views.css`) | Done |

---

## Area 3: Edge Cases & Usability (Completed in Iteration 3)

| ID | Priority | Issue | Status |
|---|---|---|---|
| UX-01 | **P0** | Typing in Notes search input triggers full-page `render()`, losing input focus on every single keystroke (`js/views/notes.js`) | Done |
| UX-02 | **P1** | Untranslated hardcoded English strings/placeholders in Arabic RTL mode (`cr`, `Manual`, `left`, `EF`, `Cr`, placeholders, `h`) (`js/views/*.js`, `js/i18n.js`) | Done |
| UX-03 | **P1** | Mobile Notes authoring lacks Markdown quick toolbar and full-note reader view (`js/views/notes.js`) | Done |
| UX-04 | **P1** | Flashcard review lacks Undo for accidental thumb taps and Shuffle option (`js/views/flashcards.js`) | Done |
| UX-05 | **P1** | Missing `dir="auto"` on user-authored bidirectional Arabic/English content (equations, code, flashcards, notes) (`js/views/*.js`, `css/views.css`) | Done |
| UX-06 | **P2** | Course card pills not clickable to filter Tasks/Flashcards/Notes; GPA table dropdown doesn't indicate task-inferred grades (`js/views/courses.js`, `js/views/insights.js`) | Done |
| UX-07 | **P2** | Weekly Timetable lacks a 1-tap Full Week Overview alongside Day View (`js/views/schedule.js`) | Done |
| UX-08 | **P2** | Pending tasks lack quick `+30m` progress button; Global Search `Enter` doesn't jump to top result (`js/views/schedule.js`, `js/views/search.js`) | Done |

---

## Area 4: Accessibility (WCAG AA), Design / RTL Symmetry & Speed (Completed in Iteration 4)

| ID | Priority | Issue | Status |
|---|---|---|---|
| A11Y-01 | **P0** | Icon-only Play buttons on Auto Plan (`[data-focus-session]`) & check-in buttons lack `aria-label` (`js/views/schedule.js`, `js/views/dashboard.js`) | Done |
| A11Y-02 | **P0** | Modals lack keyboard `Tab`/`Shift+Tab` focus trap & initial focus management (`js/app.js`) | Done |
| A11Y-03 | **P1** | Undersized mobile touch targets (`task-check-btn` 26px, `.btn-sm`/`.icon-btn-sm`/`.timer-pill` 34px) (`css/components.css`, `css/views.css`, `css/layout.css`) | Done |
| A11Y-04 | **P1** | Missing skip-to-content link; clickable `div.stat-card` not keyboard-accessible; color swatches lack `aria-pressed` (`index.html`, `js/views/dashboard.js`, `js/views/courses.js`) | Done |
| A11Y-05 | **P2** | Light-mode `--warning` (`#D97706`) & `--accent` (`#0D9488`) badge text contrast below 4.5:1 AA (`css/tokens.css`) | Done |
| DES-02 | **P1** | Physical `border-radius` on `.md-quote` breaks symmetry in RTL; Weekly canvas chart doesn't redraw on orientation/resize (`css/views.css`, `js/views/insights.js`) | Done |
| SPD-01 | **P2** | Clean ResizeObserver teardown for charts & subtle reduced-motion-safe view transition polish (`js/views/insights.js`, `css/layout.css`) | Done |

---

## Area 5: Test Coverage, SW Integrity, Stress Performance & Workflow Polish (Completed in Iteration 5)

| ID | Priority | Issue | Status |
|---|---|---|---|
| TST-01 | **P0** | No automated verification of EN/AR i18n key parity, `{var}` placeholder matching, or undefined `t('key')` references across JS files (`tests/i18n-integrity.test.mjs`) | Done |
| TST-02 | **P1** | Missing automated tests for `searchAllEntities`, `buildSampleSemester` (EN & AR referential integrity), `computeStudyStreak`, `computeCourseTaskPercentage`, and 40-task planner stress speed (`tests/stress-search-sample.test.mjs`) | Done |
| TST-03 | **P1** | No automated verification that `sw.js` precache covers 100% of app JS/CSS/icon files and manifest icons exist on disk (`tests/sw-manifest.test.mjs`) | Done |
| TST-04 | **P1** | Backup Export → Clear → Import round-trip and SW cache completeness not yet E2E-verified in browser (`Playwright E2E`) | Done |
| TST-05 | **P2** | Connect Notes → Flashcards workflow with 1-tap "Create Flashcard" action in Note Reader modal (`js/views/notes.js`, `js/views/flashcards.js`, `js/i18n.js`) | Done |

---

## Area 6: Visual Design Pixel Audit on 390×844 Phone Viewport (Completed in Iteration 6)

| ID | Priority | Issue | Status |
|---|---|---|---|
| DES-03 | **P1** | `.timer-pill { display: inline-flex }` overrides HTML `[hidden]`, showing `25:00` pill while idle and truncating Arabic header title (`css/tokens.css`, `css/layout.css`) | Done |
| DES-04 | **P2** | Clickable `<button class="stat-card">` centers content vs `<div>` stat cards; ISO date string reverses in Arabic RTL (`css/components.css`, `js/views/dashboard.js`) | Done |
| DES-05 | **P1** | 4th Insights sub-tab ("Settings") scrolls partially off-screen on 390px phones (`css/components.css`) | Done |
| DES-06 | **P2** | Weekly Study Chart Y-axis uses English `h`/`m` units in Arabic mode (`js/charts.js`) | Done |
| DES-07 | **P2** | Surface Android PWA Install button directly in top header when `beforeinstallprompt` is ready (`js/app.js`) | Done |

---

## Area 7: University Student Workflows, Live Exam Countdowns & PWA Polish (Completed in Iteration 7)

| ID | Priority | Issue | Status |
|---|---|---|---|
| EDG-01 | **P1** | Attendance tracker only logs today — no modal to log past dates or excuse notes (`js/views/insights.js`) | Done |
| EDG-02 | **P1** | Missing unobtrusive Offline status indicator when `!navigator.onLine` (`js/app.js`, `css/layout.css`) | Done |
| EDG-03 | **P1** | Creating many flashcards one-by-one is slow — add Bulk Quick-Add (`Question :: Answer` or Tab-separated) with atomic batch save (`js/sm2.js`, `js/views/flashcards.js`) | Done |
| EDG-04 | **P1** | Add live ticking Next Exam Countdown spotlight card (`Dd Hh Mm`) on Dashboard with 1-tap Study CTA (`js/views/dashboard.js`, `js/utils.js`) | Done |
| EDG-05 | **P2** | Add Sort selector (`Due Date`, `Difficulty`, `Priority`) on Tasks & Exams tab (`js/views/schedule.js`) | Done |
| EDG-06 | **P2** | Add Screen Wake Lock API while Focus Timer runs on Android phones + quick Custom duration presets (`25/45/50/60m`) (`js/timer.js`, `js/views/focus.js`) | Done |
