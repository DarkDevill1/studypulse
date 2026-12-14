/**
 * Dashboard (Today) View:
 * - First-minute Welcome Hero (when empty)
 * - Key KPI stats (Streak, Studied Today, Due Cards, Today's Plan)
 * - Missed-session auto-reschedule banner if any past sessions are uncompleted
 * - Today's Classes (with 1-tap attendance check-in)
 * - Today's Auto-Scheduled Study Plan (with 1-tap Focus & Complete)
 * - Upcoming Exams & Deadlines with live countdown badges
 */

import { t, getLang, formatCountdown, formatDateLocalized, formatRelativeDate } from '../i18n.js';
import { icon } from '../icons.js';
import { computeStudyStreak } from '../charts.js';
import { isCardDue } from '../sm2.js';
import { escapeHtml, formatDurationCompact, hexToRgba, localDateFromIso, nowTimeStr, parseDateStr, timeToMinutes, toDateStr } from '../utils.js';

let examCountdownInterval = null;

function formatExactExamParts(dueDate, dueTime = '09:00', now = new Date()) {
  const d = parseDateStr(dueDate);
  const [hh, mm] = (dueTime || '09:00').split(':').map(Number);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0);
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  return { days, hours, mins, expired: diffMs <= 0 };
}

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return t('greetingMorning');
  if (hr < 18) return t('greetingAfternoon');
  return t('greetingEvening');
}

export function renderDashboardView(container, app) {
  const { courses, timetable, tasks, studySessions, focusLogs, flashcards, settingsMap } = app.state;
  const lang = getLang();
  const todayStr = toDateStr();
  const todayDow = new Date().getDay();
  const nowStr = nowTimeStr();
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const isEmpty = courses.length === 0 && tasks.length === 0 && !settingsMap.onboardingDismissed;

  // Stats
  const streak = computeStudyStreak({ focusLogs, studySessions, todayStr });
  const studiedTodayMin = focusLogs
    .filter((l) => l.mode !== 'short_break' && l.mode !== 'long_break' && localDateFromIso(l.startedAt) === todayStr)
    .reduce((sum, l) => sum + (Number(l.actualMinutes) || 0), 0);
  const dueCardsCount = flashcards.filter((c) => isCardDue(c, todayStr)).length;

  // Today's classes sorted by startTime
  const todayClasses = timetable
    .filter((tt) => Number(tt.dayOfWeek) === todayDow)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  // Today's study sessions sorted by startTime
  const todayPlan = studySessions
    .filter((s) => s.date === todayStr)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  const activeTodayPlan = todayPlan.filter((s) => s.status !== 'missed');
  const doneTodayPlan = activeTodayPlan.filter((s) => s.status === 'completed').length;

  // Detect any unrescheduled past planned sessions
  const unrescheduledMissed = studySessions.filter(
    (s) =>
      s.status === 'planned' &&
      (s.date < todayStr || (s.date === todayStr && timeToMinutes(s.endTime) <= timeToMinutes(nowStr)))
  );

  // Upcoming tasks/exams sorted by dueDate
  const allPendingTasks = tasks
    .filter((tk) => tk.status !== 'done')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const pendingTasksCount = allPendingTasks.length;
  const upcomingTasks = allPendingTasks.slice(0, 6);

  // Next upcoming exam for live countdown spotlight
  const nextExam = allPendingTasks.find(
    (tk) => tk.type === 'exam' && tk.dueDate && tk.dueDate >= todayStr && !formatExactExamParts(tk.dueDate, tk.dueTime).expired
  );
  const nextExamCourse = nextExam ? courseMap.get(nextExam.courseId) : null;
  const nextExamParts = nextExam ? formatExactExamParts(nextExam.dueDate, nextExam.dueTime) : null;

  const nextExamHtml = nextExam
    ? `
      <section class="card course-card" style="--course-color:${escapeHtml(nextExamCourse?.color || '#4F46E5')};margin-bottom:14px">
        <div class="row-between" style="flex-wrap:wrap;gap:10px">
          <div style="min-width:0;flex:1 1 200px">
            <div class="row-wrap" style="gap:6px;margin-bottom:4px">
              <span class="badge badge-danger">${icon('clock', 12)} ${escapeHtml(t('nextExamLabel'))}</span>
              ${nextExamCourse ? `<span class="course-chip" style="background:${hexToRgba(nextExamCourse.color, 0.14)};color:${escapeHtml(nextExamCourse.color)}">${escapeHtml(nextExamCourse.code)}</span>` : ''}
            </div>
            <div style="font-weight:800;font-size:1.02rem" dir="auto">${escapeHtml(nextExam.title)}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px">${escapeHtml(formatDateLocalized(nextExam.dueDate, { weekday: 'short', month: 'short', day: 'numeric' }))} · ${escapeHtml(nextExam.dueTime || '09:00')}</div>
          </div>
          <div class="row-wrap" style="gap:8px;align-items:center">
            <div id="live-exam-countdown" style="display:flex;gap:6px;font-variant-numeric:tabular-nums" dir="ltr">
              <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${nextExamParts.days}${lang === 'ar' ? ' ي' : 'd'}</span>
              <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${nextExamParts.hours}${lang === 'ar' ? ' س' : 'h'}</span>
              <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${nextExamParts.mins}${lang === 'ar' ? ' د' : 'm'}</span>
            </div>
            <button class="btn btn-sm btn-primary" data-study-next-exam="${escapeHtml(nextExam.id)}">${icon('play', 14)} ${escapeHtml(t('studyForExamBtn'))}</button>
          </div>
        </div>
      </section>
    `
    : '';

  const welcomeHtml = isEmpty
    ? `
      <section class="welcome-hero">
        <h2>${escapeHtml(t('welcomeTitle'))}</h2>
        <p>${escapeHtml(t('welcomeSub'))}</p>
        <div class="row-wrap">
          <button class="btn btn-hero-primary" data-action="load-sample">
            ${icon('sparkles', 17)} ${escapeHtml(t('loadSampleBtn'))}
          </button>
          <button class="btn btn-hero-secondary" data-action="quick-add-course">
            ${icon('plus', 17)} ${escapeHtml(t('startFreshBtn'))}
          </button>
        </div>
      </section>
    `
    : '';

  const missedBannerHtml =
    unrescheduledMissed.length > 0
      ? `
      <div class="banner banner-warning" style="margin-bottom:14px; justify-content:space-between; align-items:center; flex-wrap:wrap;">
        <div class="row-wrap">
          ${icon('alert', 18)}
          <span>${escapeHtml(t('missedNotice', { n: unrescheduledMissed.length }))}</span>
        </div>
        <button class="btn btn-sm btn-primary" data-action="reschedule-plan">
          ${icon('refresh', 15)} ${escapeHtml(t('rescheduleMissedBtn', { n: unrescheduledMissed.length }))}
        </button>
      </div>
    `
      : '';

  const classesHtml =
    todayClasses.length === 0
      ? `<p style="color:var(--text-muted); margin:4px 0 0; font-size:0.88rem;">${escapeHtml(t('noClassesToday'))}</p>`
      : `<div class="stack-sm">
          ${todayClasses
            .map((cls) => {
              const c = courseMap.get(cls.courseId);
              const color = c?.color || '#4F46E5';
              const typeKey = cls.type === 'lab' ? 'typeLab' : cls.type === 'tutorial' ? 'typeTutorial' : 'typeLecture';
              return `
                <div class="session-row" style="--course-color:${escapeHtml(color)}">
                  <div class="session-time">${escapeHtml(cls.startTime)}<br><span style="color:var(--text-muted);font-weight:500">${escapeHtml(cls.endTime)}</span></div>
                  <div class="session-info">
                    <div class="session-title">${escapeHtml(c ? `${c.code} · ${c.name}` : t('general'))}</div>
                    <div class="session-sub">
                      <span class="badge badge-neutral">${escapeHtml(t(typeKey))}</span>
                      ${cls.room ? `<span>${escapeHtml(cls.room)}</span>` : ''}
                    </div>
                  </div>
                  ${
                    c
                      ? `<div class="row-wrap" style="gap:4px">
                          <button class="btn btn-sm btn-secondary" aria-label="${escapeHtml(t('checkInPresent'))}: ${escapeHtml(c.code)}" title="${escapeHtml(t('checkInPresent'))}" data-checkin-course="${escapeHtml(c.id)}" data-checkin-status="present" data-checkin-tt="${escapeHtml(cls.id)}">${icon('check', 14)}</button>
                          <button class="btn btn-sm btn-ghost" aria-label="${escapeHtml(t('checkInAbsent'))}: ${escapeHtml(c.code)}" title="${escapeHtml(t('checkInAbsent'))}" data-checkin-course="${escapeHtml(c.id)}" data-checkin-status="absent" data-checkin-tt="${escapeHtml(cls.id)}">${icon('x', 14)}</button>
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>`;

  const planHtml =
    todayPlan.length === 0
      ? `<div class="stack-sm" style="align-items:flex-start">
          <p style="color:var(--text-muted); margin:4px 0; font-size:0.88rem;">${escapeHtml(t('noPlanToday'))}</p>
          <button class="btn btn-sm btn-primary" data-action="reschedule-plan">
            ${icon('sparkles', 15)} ${escapeHtml(t('generatePlanCta'))}
          </button>
        </div>`
      : `<div class="stack-sm">
          ${todayPlan
            .map((sess) => {
              const c = courseMap.get(sess.courseId);
              const color = c?.color || '#4F46E5';
              const isDone = sess.status === 'completed';
              const isMissed = sess.status === 'missed';
              return `
                <div class="session-row ${isDone ? 'is-done' : ''} ${isMissed ? 'is-missed' : ''}" style="--course-color:${escapeHtml(color)}">
                  <div class="session-time">${escapeHtml(sess.startTime)}<br><span style="color:var(--text-muted);font-weight:500">${escapeHtml(sess.endTime)}</span></div>
                  <div class="session-info">
                    <div class="session-title ${isDone ? 'task-title-done' : ''}" dir="auto">${escapeHtml(sess.title)}</div>
                    <div class="session-sub">
                      ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}"><span class="course-dot" style="background:${escapeHtml(color)}"></span>${escapeHtml(c.code || c.name)}</span>` : ''}
                      <span>${formatDurationCompact(sess.durationMinutes, lang)}</span>
                      ${sess.rescheduledFrom ? `<span class="badge badge-warning">${escapeHtml(t('rescheduledTag', { date: formatRelativeDate(sess.rescheduledFrom, todayStr) }))}</span>` : ''}
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:5px">
                    ${
                      isMissed
                        ? `<span class="badge badge-danger">${escapeHtml(t('missed'))}</span>`
                        : !isDone
                          ? `<button class="btn btn-sm btn-primary" data-focus-session="${escapeHtml(sess.id)}">${icon('play', 14)} ${escapeHtml(t('startFocus'))}</button>
                             <button class="btn btn-sm btn-secondary" aria-label="${escapeHtml(t('markDone'))}: ${escapeHtml(sess.title)}" title="${escapeHtml(t('markDone'))}" data-complete-session="${escapeHtml(sess.id)}">${icon('check', 14)}</button>`
                          : `<span class="badge badge-success">${escapeHtml(t('completed'))}</span>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>`;

  const deadlinesHtml =
    upcomingTasks.length === 0
      ? `<p style="color:var(--text-muted); margin:4px 0 0; font-size:0.88rem;">${escapeHtml(t('noTasksYet'))}</p>`
      : `<div class="stack-sm">
          ${upcomingTasks
            .map((tk) => {
              const c = courseMap.get(tk.courseId);
              const color = c?.color || '#4F46E5';
              const cd = formatCountdown(tk.dueDate, tk.dueTime);
              const badgeCls =
                cd.urgency === 'overdue'
                  ? 'badge-danger'
                  : cd.urgency === 'urgent'
                    ? 'badge-warning'
                    : cd.urgency === 'soon'
                      ? 'badge-primary'
                      : 'badge-neutral';
              const typeKey = { exam: 'typeExam', assignment: 'typeAssignment', project: 'typeProject', quiz: 'typeQuiz' }[tk.type] || 'typeAssignment';
              const est = Number(tk.estimatedHours) || 0;
              const done = Number(tk.completedHours) || 0;
              const pct = est > 0 ? Math.min(100, Math.round((done / est) * 100)) : 0;

              return `
                <div class="session-row" style="--course-color:${escapeHtml(color)}">
                  <button class="task-check-btn" aria-label="${escapeHtml(t('markDone'))}" data-toggle-task="${escapeHtml(tk.id)}">${icon('check', 15)}</button>
                  <div class="session-info">
                    <div class="session-title" dir="auto">${escapeHtml(tk.title)}</div>
                    <div class="session-sub">
                      ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code || c.name)}</span>` : ''}
                      <span class="badge badge-neutral">${escapeHtml(t(typeKey))}</span>
                      ${est > 0 ? `<span>${escapeHtml(formatDurationCompact(done * 60, lang))}/${escapeHtml(formatDurationCompact(est * 60, lang))} (${pct}%)</span>` : ''}
                    </div>
                  </div>
                  <span class="badge ${badgeCls}">${escapeHtml(cd.label)}</span>
                </div>
              `;
            })
            .join('')}
        </div>`;

  container.innerHTML = `
    ${welcomeHtml}
    ${missedBannerHtml}

    <div class="section-header">
      <div>
        <h2 class="section-title" style="font-size:1.25rem">${escapeHtml(getGreeting())} 👋</h2>
        <div style="font-size:0.84rem;color:var(--text-muted)">${escapeHtml(formatDateLocalized(todayStr, { weekday: 'long', month: 'long', day: 'numeric' }))}</div>
      </div>
      <div class="row-wrap">
        <button class="btn btn-sm btn-secondary" data-action="quick-add-task">${icon('plus', 15)} ${escapeHtml(t('addTaskQuick'))}</button>
        <button class="btn btn-sm btn-primary" data-action="go-focus">${icon('play', 15)} ${escapeHtml(t('startFocus'))}</button>
      </div>
    </div>

    ${nextExamHtml}

    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card">
        <span class="stat-label">${icon('flame', 14)} ${escapeHtml(t('streakLabel'))}</span>
        <span class="stat-value">${streak}</span>
        <span class="stat-sub">${escapeHtml(t('daysShort', { n: streak }))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${icon('clock', 14)} ${escapeHtml(t('studiedToday'))}</span>
        <span class="stat-value">${escapeHtml(formatDurationCompact(studiedTodayMin, lang))}</span>
        <span class="stat-sub">${doneTodayPlan}/${activeTodayPlan.length} ${escapeHtml(t('planned'))}</span>
      </div>
      <button type="button" class="stat-card" data-action="go-flashcards">
        <span class="stat-label">${icon('cards', 14)} ${escapeHtml(t('dueFlashcards'))}</span>
        <span class="stat-value">${dueCardsCount}</span>
        <span class="stat-sub">${escapeHtml(t('cardsTotalCount', { n: flashcards.length }))}</span>
      </button>
      <button type="button" class="stat-card" data-action="go-tasks">
        <span class="stat-label">${icon('checkSquare', 14)} ${escapeHtml(t('navTasks'))}</span>
        <span class="stat-value">${pendingTasksCount}</span>
        <span class="stat-sub">${escapeHtml(t('filterPending'))}</span>
      </button>
    </div>

    <div class="grid-2">
      <section class="card stack-sm">
        <div class="row-between">
          <h3 class="section-title">${icon('sparkles', 17)} ${escapeHtml(t('todaysStudyPlan'))}</h3>
          <button class="btn btn-sm btn-ghost" data-action="go-plan">${escapeHtml(t('navAutoPlan'))}</button>
        </div>
        ${planHtml}
      </section>

      <section class="card stack-sm">
        <div class="row-between">
          <h3 class="section-title">${icon('calendar', 17)} ${escapeHtml(t('todaysClasses'))}</h3>
          <button class="btn btn-sm btn-ghost" data-action="go-timetable">${escapeHtml(t('navTimetable'))}</button>
        </div>
        ${classesHtml}
      </section>
    </div>

    <section class="card stack-sm" style="margin-top:14px">
      <div class="row-between">
        <h3 class="section-title">${icon('alert', 17)} ${escapeHtml(t('upcomingDeadlines'))}</h3>
        <button class="btn btn-sm btn-ghost" data-action="go-tasks">${escapeHtml(t('navTasks'))}</button>
      </div>
      ${deadlinesHtml}
    </section>
  `;

  if (examCountdownInterval) {
    clearInterval(examCountdownInterval);
    examCountdownInterval = null;
  }
  if (nextExam) {
    container.querySelector('[data-study-next-exam]')?.addEventListener('click', () => app.actions.startFocusForTask(nextExam));
    examCountdownInterval = setInterval(() => {
      const box = document.getElementById('live-exam-countdown');
      if (!box) {
        clearInterval(examCountdownInterval);
        examCountdownInterval = null;
        return;
      }
      const p = formatExactExamParts(nextExam.dueDate, nextExam.dueTime);
      box.innerHTML = `
        <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${p.days}${lang === 'ar' ? ' ي' : 'd'}</span>
        <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${p.hours}${lang === 'ar' ? ' س' : 'h'}</span>
        <span class="badge badge-primary" style="font-size:0.88rem;padding:6px 10px">${p.mins}${lang === 'ar' ? ' د' : 'm'}</span>
      `;
    }, 30000);
  }

  // Bind events
  container.querySelector('[data-action="load-sample"]')?.addEventListener('click', () => app.actions.loadSampleSemester());
  container.querySelector('[data-action="quick-add-course"]')?.addEventListener('click', () => {
    app.actions.navigate('tools', 'courses');
    setTimeout(() => app.actions.openCourseModal(), 40);
  });
  container.querySelector('[data-action="quick-add-task"]')?.addEventListener('click', () => {
    app.actions.navigate('schedule', 'tasks');
    setTimeout(() => app.actions.openTaskModal(), 40);
  });
  container.querySelector('[data-action="go-focus"]')?.addEventListener('click', () => app.actions.navigate('focus'));
  container.querySelector('[data-action="go-flashcards"]')?.addEventListener('click', () => app.actions.navigate('tools', 'flashcards'));
  container.querySelector('[data-action="go-tasks"]')?.addEventListener('click', () => app.actions.navigate('schedule', 'tasks'));
  container.querySelector('[data-action="go-plan"]')?.addEventListener('click', () => app.actions.navigate('schedule', 'plan'));
  container.querySelector('[data-action="go-timetable"]')?.addEventListener('click', () => app.actions.navigate('schedule', 'timetable'));

  container.querySelectorAll('[data-action="reschedule-plan"]').forEach((btn) => {
    btn.addEventListener('click', () => app.actions.regenerateStudyPlan({ silent: false }));
  });

  container.querySelectorAll('[data-focus-session]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sess = studySessions.find((s) => s.id === btn.dataset.focusSession);
      if (sess) app.actions.startFocusForSession(sess);
    });
  });

  container.querySelectorAll('[data-complete-session]').forEach((btn) => {
    btn.addEventListener('click', () => app.actions.completeStudySession(btn.dataset.completeSession));
  });

  container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', () => app.actions.toggleTaskStatus(btn.dataset.toggleTask));
  });

  container.querySelectorAll('[data-checkin-course]').forEach((btn) => {
    btn.addEventListener('click', () =>
      app.actions.quickLogAttendance(btn.dataset.checkinCourse, btn.dataset.checkinStatus, btn.dataset.checkinTt)
    );
  });
}
