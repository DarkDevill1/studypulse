# StudyPulse (نبض الدراسة) — Architecture & Implementation Plan

## Vision
An offline-first, zero-account, zero-server Progressive Web App (PWA) built with pure HTML5, modern CSS, ES Modules JavaScript, and IndexedDB. Designed for Android installability and instant first-minute usability for any university student, in both **English (LTR)** and **Arabic (RTL)**.

---

## Core Design Principles
1. **Offline-First & Zero External Dependencies**: No CDNs, no runtime npm dependencies, no external fonts/icons required. Works identically with airplane mode enabled after first visit.
2. **First-Minute Usability**: Clean empty states with a 1-tap **"Load Sample Semester"** option (localized in EN/AR) and a 1-tap **"Add First Course"** flow so students immediately understand every capability.
3. **Android-First Mobile Ergonomics**: Sticky compact header, thumb-reachable 5-destination bottom navigation bar on mobile (`< 900px`), persistent sidebar on desktop (`>= 900px`), `>= 44px` tap targets, safe-area inset handling (`env(safe-area-inset-*)`), and `manifest.webmanifest` + Service Worker for Android installation.
4. **Full Bilingual RTL/LTR**: Logical CSS properties (`margin-inline`, `padding-inline`, `inset-inline`, `border-inline`) so toggling between Arabic (`dir="rtl"`) and English (`dir="ltr"`) mirrors layouts seamlessly with zero broken alignments.
5. **Data Safety & Determinism**: IndexedDB persistence with structured schema versioning, atomic JSON backup export/import with schema validation, and pure unit-tested domain modules (planner, SM-2, GPA, attendance).

---

## Architecture & File Map

```
/
├── index.html                  # App shell, semantic landmarks, modal/toast containers
├── manifest.webmanifest        # Android PWA manifest (standalone, icons, shortcuts)
├── sw.js                       # Offline-first Service Worker with precaching & versioned cache cleanup
├── PLAN.md                     # Architecture & feature specification (this file)
├── BACKLOG.md                  # Phase 2 ranked audit findings & improvement queue
├── PROGRESS.md                 # Chronological log of completed builds, audits, and fixes
├── icons/
│   ├── icon.svg                # Source vector icon
│   ├── icon-192.png            # Android launcher icon (192x192)
│   ├── icon-512.png            # Splash / Play-grade icon (512x512)
│   └── icon-maskable-512.png   # Adaptive maskable icon with safe-zone padding
├── css/
│   ├── tokens.css              # Color palette (light/dark), spacing, radii, typography, focus rings
│   ├── layout.css              # Responsive shell (sidebar / bottom nav), header, containers
│   ├── components.css          # Cards, buttons, forms, modals, badges, progress bars, search overlay, toasts
│   └── views.css               # Timetable, timer ring, 3D flashcard flip, markdown notes, charts, heatmap
├── js/
│   ├── app.js                  # State store, navigation/router, modal/toast manager, PWA install & SW wiring
│   ├── db.js                   # IndexedDB abstraction (StudyPulseDB v1), CRUD, backup export/import + validation
│   ├── i18n.js                 # Complete EN & AR translations, date/time & countdown formatters, RTL switcher
│   ├── icons.js                # Inline SVG icon registry (stroke-based, crisp at any DPI)
│   ├── utils.js                # IDs, date/time helpers, safe HTML escaping, XSS-safe markdown parser, helpers
│   ├── planner.js              # Auto study planner: free-slot math, urgency scoring, interleaving, missed rescheduling
│   ├── sm2.js                  # SM-2 spaced repetition algorithm & interval previewer
│   ├── gpa.js                  # GPA engine, editable grading scales, presets (4.0 / 5.0 / Custom), What-If simulator
│   ├── attendance.js           # Attendance percentage, status thresholds, safe-to-miss & recovery calculator
│   ├── timer.js                # Focus timer engine (Pomodoro/Custom/Stopwatch), Web Audio chime, reload persistence
│   ├── charts.js               # High-DPI Canvas/SVG charts (Weekly Hours, Course Donut, Mastery, 28-Day Heatmap)
│   ├── sample-data.js          # Bilingual sample university semester generator
│   └── views/
│       ├── dashboard.js        # Today view: live countdowns, today's sessions, quick actions, streak summary
│       ├── courses.js          # Courses grid, CRUD modal, per-course quick overview
│       ├── schedule.js         # Sub-tabs: Weekly Timetable, Auto Study Plan, Assignments & Exams with countdowns
│       ├── focus.js            # Focus timer UI, session linking, custom settings, session history
│       ├── flashcards.js       # Deck browser, card CRUD, SM-2 review session with flip & keyboard shortcuts
│       ├── notes.js            # Course notes list, pin/tag filter, split editor/preview with safe Markdown
│       ├── insights.js         # Sub-tabs: Progress Charts, GPA Calculator, Attendance Tracker, Settings & Backup
│       └── search.js           # Global instant search across all entities with deep navigation
├── scripts/
│   └── generate-icons.py       # Pure-Python PNG icon generator (zero external dependencies)
└── tests/
    ├── planner.test.mjs        # Unit tests for auto-scheduling, conflicts, interleaving, missed rescheduling
    ├── sm2.test.mjs            # Unit tests for SM-2 scheduling and edge cases
    ├── gpa.test.mjs            # Unit tests for GPA calculation, grading scales, cumulative & what-if
    ├── attendance.test.mjs     # Unit tests for attendance thresholds, safe misses, recovery classes
    ├── utils.test.mjs          # Unit tests for markdown sanitization, date/time helpers
    └── backup.test.mjs         # Unit tests for backup schema validation & normalization
```

---

## Data Schema (IndexedDB: `StudyPulseDB` v1)

| Object Store | Key | Core Fields |
|---|---|---|
| `courses` | `id` | `code`, `name`, `instructor`, `room`, `credits`, `color`, `difficulty` (1-5), `targetAttendance` (75), `currentGrade`, `createdAt`, `updatedAt` |
| `timetable` | `id` | `courseId`, `dayOfWeek` (0-6), `startTime`, `endTime`, `type` (`lecture`/`lab`/`tutorial`), `room`, `notes` |
| `tasks` | `id` | `courseId`, `title`, `type` (`exam`/`assignment`/`project`/`quiz`), `dueDate`, `dueTime`, `priority`, `difficulty` (1-5), `estimatedHours`, `completedHours`, `status` (`todo`/`in_progress`/`done`), `weight`, `score`, `maxScore`, `notes`, `createdAt` |
| `studySessions` | `id` | `courseId`, `taskId`, `title`, `date`, `startTime`, `endTime`, `durationMinutes`, `status` (`planned`/`completed`/`missed`/`rescheduled`), `autoGenerated`, `rescheduledFrom`, `actualMinutes`, `createdAt` |
| `focusLogs` | `id` | `courseId`, `taskId`, `studySessionId`, `mode`, `plannedMinutes`, `actualMinutes`, `completed`, `startedAt`, `endedAt`, `note` |
| `flashcards` | `id` | `courseId`, `deckName`, `front`, `back`, `tags`, `easeFactor`, `interval`, `repetitions`, `nextReviewDate`, `lastReviewedAt`, `lapses`, `createdAt` |
| `notes` | `id` | `courseId`, `title`, `content`, `tags`, `pinned`, `createdAt`, `updatedAt` |
| `attendance` | `id` | `courseId`, `date`, `timetableId`, `status` (`present`/`absent`/`late`/`excused`), `note` |
| `settings` | `key` | `language`, `theme`, `weekStart`, `availability`, `gradingScale`, `priorGpa`, `pomodoroConfig`, `timerState`, `onboardingDismissed` |

---

## Feature Specifications

### 1. Courses, Weekly Timetable, Assignments, Exams & Deadlines
- Full CRUD for courses with color swatches, credit hours, difficulty rating (1–5), instructor, room, and target attendance %.
- Weekly timetable supporting configurable week start (Saturday / Sunday / Monday), conflict detection warning when adding overlapping classes, day selector on mobile and clean week view on desktop, plus 1-tap attendance check-in.
- Assignments, exams, projects, and quizzes with live countdown badges (days/hours remaining, overdue alerts), status toggles, progress tracking (`completedHours / estimatedHours`), filtering by course/type/status, and sorting by due date or urgency.

### 2. Automatic Study Plan & Missed Session Rescheduling
- Computes free study windows per day by subtracting weekly timetable classes (+ 15 min transition buffer) and existing completed/manual sessions from user-defined daily availability windows.
- Scores incomplete tasks/exams using urgency (`daysUntilDue`), type weight (Exam > Project > Assignment > Quiz), task difficulty, and course difficulty.
- Distributes blocks across days with cognitive interleaving (caps consecutive blocks of the same subject unless deadline is imminent) and respects `maxDailyHours`.
- Automatically detects past uncompleted (`planned`) sessions, marks them as `missed` / `rescheduled`, preserves their remaining study hours, and schedules replacement sessions marked with a "Rescheduled" indicator before the exam/deadline.
- Surfaces clear capacity/overflow warnings whenever available free hours are insufficient before a deadline.

### 3. Focus Timer & Session History
- Pomodoro, Short Break, Long Break, Custom Timer, and Count-Up Stopwatch modes.
- Optional linking to a Course, Task, or Planned Study Session (finishing updates session status and task `completedHours`).
- Persists active timer start timestamp & remaining duration so closing/reloading the browser resumes accurately.
- Synthesized Web Audio chime (toggleable, offline-native) + visual completion notification.
- History table with daily/weekly/total stats and ability to delete erroneous logs.

### 4. Flashcards with Spaced Repetition (SM-2)
- Organize cards by course and deck name.
- SM-2 rating controls: **Again**, **Hard**, **Good**, **Easy**, each previewing the computed next interval.
- Re-queues "Again" cards within the active review session until recalled.
- Supports keyboard shortcuts (`Space` flip, `1-4` rate) and smooth flip animation respecting `prefers-reduced-motion`.

### 5. Notes per Course, GPA Calculator & Attendance Tracker
- **Notes**: Course-scoped notes with pinning, tags, search, word count, and XSS-safe Markdown preview (headings, lists, checklists, inline/block code, bold/italic, quotes).
- **GPA Calculator**: Fully editable grading scale table (letter, min %, grade points) with 1-tap presets (4.0 US/Intl, 5.0 Gulf/Saudi, 4.0 Plus/Minus), Semester GPA, Cumulative GPA (with prior GPA + credits), and instant What-If simulation.
- **Attendance Tracker**: Present/Absent/Late/Excused logging per course, percentage vs target bar, and automatic Safe-to-Miss / Classes-Needed-to-Recover advisor.

### 6. Progress Charts, Search, Dark Mode, Backup & Bilingual RTL
- Custom high-DPI Canvas/SVG charts (Weekly Study Hours, Course Distribution Donut, Flashcard Mastery, 28-Day Streak Heatmap).
- Instant Global Search modal across all stores (`Ctrl+K` / header search icon).
- Light / Dark / System theme switcher with smooth contrast-checked palettes.
- JSON Backup Export (versioned envelope with counts) and Import (schema-validated, Merge or Replace mode).
- Instant EN/AR language toggle updating `document.documentElement.lang`, `dir`, UI copy, date/countdown formatting, and chart labels.

---

## Verification & Phase 2 Continuous Audit Plan
- **Automated Unit Tests**: Run via `node --test tests/*.test.mjs` covering planner, SM-2, GPA, attendance, utils, and backup validation.
- **Mobile Viewport E2E Verification**: Serve app locally and test on phone viewport (`390x844`, both LTR EN and RTL AR, Light and Dark modes) via Playwright to verify zero console errors, no horizontal overflow, working modals/tabs/charts/rescheduler/flashcards/backup.
- **Phase 2 Loop**: Continuously audit one area per iteration (scheduling logic -> data loss -> edge cases -> usability -> accessibility -> speed -> design -> tests), rank findings in `BACKLOG.md`, fix highest-impact issues, test on mobile viewport, commit, and log in `PROGRESS.md`.
