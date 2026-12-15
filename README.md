# StudyPulse — Offline University Study Planner

An offline-first, installable PWA that plans a university student's semester end to end: courses and timetable, assignments and exams, an automatic study plan that reschedules missed sessions, a Pomodoro focus timer, SM-2 spaced-repetition flashcards, Markdown notes, a GPA calculator, and an attendance tracker. Fully bilingual — English (LTR) and Arabic (RTL) — with light, dark, and system themes.

Everything runs on-device. No account, no server, no tracking: all data lives in IndexedDB and the app works completely offline after the first load.

## Features

- **Automatic study planner** — generates study sessions from your tasks, exams, timetable, and free availability windows, with conflict detection, exam-day blockouts, and missed-session rescheduling.
- **Courses & timetable** — weekly schedule with day view and full-week overview, multi-conflict badges, and plan-outdated flags when the timetable changes.
- **Tasks & exams** — deadlines with live countdown badges, a ticking Next Exam spotlight card on the dashboard, and sorting by due date, priority, or difficulty.
- **Focus timer** — Pomodoro, short/long break, custom durations (25/45/50/60m presets), and stopwatch, with screen wake lock while running and sleep-safe elapsed-time capping.
- **Flashcards** — SM-2 spaced repetition with undo, shuffle, deck stats, and Bulk Quick-Add (`Question :: Answer` or Tab-separated lines).
- **Notes** — Markdown editor with quick toolbar, full-note reader, and one-tap "Make Flashcard" from any note.
- **GPA calculator** — configurable grading scale with task-inferred grade hints.
- **Attendance tracker** — present/absent/late/excused logging for today or any past date with excuse notes, plus a safe-to-miss advisor per course.
- **Insights** — study streaks, weekly charts, and a 28-day activity heatmap.
- **Global search** — Ctrl+K across courses, tasks, flashcards, and notes.
- **Backup** — JSON export/import (replace or merge, with validation and confirmation), persistent-storage request, and a sample semester to explore with.
- **Offline PWA** — service-worker precache of the full app shell, installable manifest with shortcuts, and an unobtrusive offline status indicator.

## Tech

- Vanilla HTML, CSS, and ES modules — zero dependencies, no build step.
- IndexedDB (`StudyPulseDB`) for persistence, with cross-tab sync via `BroadcastChannel`.
- Hand-rolled i18n with verified EN/AR key parity, WCAG AA contrast, modal focus traps, and 38px+ touch targets.

## Run it

Serve the folder with any static server and open it in a browser:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

On Android Chrome, use "Install app" to add it to the home screen for full-screen offline use.

## Tests

```bash
npm test
```

35 unit tests (Node's built-in runner) cover the planner, SM-2, GPA, attendance, timer, backup validation, i18n integrity, and service-worker/manifest completeness.

## Screenshots

Real screens from the app on a phone-sized viewport, using the sample semester.

**Dashboard** — next-exam countdown, streak, cards due, and today's auto-generated study plan.

![StudyPulse dashboard](screenshots/dashboard.png)

**Study Plan** — sessions generated around your timetable, with missed ones rescheduled automatically.

![StudyPulse study plan](screenshots/schedule.png)

**Flashcards** — SM-2 review with flip, rating buttons, and the next interval shown on each rating.

![StudyPulse flashcards review](screenshots/flashcards.png)

**Focus Timer** — Pomodoro, break, custom, and stopwatch modes with study-time stats.

![StudyPulse focus timer](screenshots/focus.png)

## Project docs

Development history and audit backlog live in [`docs/`](docs/): `PLAN.md`, `PROGRESS.md`, `BACKLOG.md`.
