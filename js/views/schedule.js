/**
 * Schedule Hub View with 3 sub-tabs:
 *  1. Weekly Timetable (with conflict warnings & 1-tap attendance check-in)
 *  2. Auto Study Plan (generates plan around timetable, reschedules missed sessions, configurable free hours)
 *  3. Assignments, Exams & Deadlines (with live countdowns, filters & quick progress)
 */

import { t, getLang, getDayName, formatCountdown, formatRelativeDate } from '../i18n.js';
import { icon } from '../icons.js';
import { DEFAULT_AVAILABILITY, detectTimetableConflicts, normalizeAvailability } from '../planner.js';
import { addDays, escapeHtml, formatDurationCompact, generateId, hexToRgba, timeToMinutes, toDateStr } from '../utils.js';

function getOrderedDays(weekStart = 6) {
  const start = Number(weekStart) || 0;
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7);
}

export function openTimetableModal(app, existing = null, defaultDow = null) {
  const { courses, timetable } = app.state;
  const isEdit = Boolean(existing);
  const dowVal = existing ? Number(existing.dayOfWeek) : (defaultDow ?? new Date().getDay());

  const bodyHtml = `
    <form id="tt-form" class="form-grid">
      <div class="field">
        <label for="tt-course">${escapeHtml(t('navCourses'))}</label>
        <select id="tt-course" name="courseId" class="select">
          <option value="">${escapeHtml(t('general'))}</option>
          ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tt-day">${escapeHtml(t('dayOfWeek'))}</label>
          <select id="tt-day" name="dayOfWeek" class="select">
            ${[0, 1, 2, 3, 4, 5, 6].map((d) => `<option value="${d}" ${dowVal === d ? 'selected' : ''}>${escapeHtml(getDayName(d))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="tt-type">${escapeHtml(t('classType'))}</label>
          <select id="tt-type" name="type" class="select">
            <option value="lecture" ${existing?.type === 'lecture' ? 'selected' : ''}>${escapeHtml(t('typeLecture'))}</option>
            <option value="lab" ${existing?.type === 'lab' ? 'selected' : ''}>${escapeHtml(t('typeLab'))}</option>
            <option value="tutorial" ${existing?.type === 'tutorial' ? 'selected' : ''}>${escapeHtml(t('typeTutorial'))}</option>
          </select>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tt-start">${escapeHtml(t('startTime'))}</label>
          <input id="tt-start" name="startTime" type="time" class="input" required value="${escapeHtml(existing?.startTime || '09:00')}">
        </div>
        <div class="field">
          <label for="tt-end">${escapeHtml(t('endTime'))}</label>
          <input id="tt-end" name="endTime" type="time" class="input" required value="${escapeHtml(existing?.endTime || '10:30')}">
        </div>
      </div>

      <div id="tt-conflict-box"></div>

      <div class="field">
        <label for="tt-room">${escapeHtml(t('room'))}</label>
        <input id="tt-room" name="room" class="input" maxlength="50" value="${escapeHtml(existing?.room || '')}">
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="tt-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: isEdit ? t('editClass') : t('addClass'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      const form = modalEl.querySelector('#tt-form');
      const conflictBox = modalEl.querySelector('#tt-conflict-box');
      const courseMap = new Map(courses.map((c) => [c.id, c]));

      const checkConflicts = () => {
        const fd = new FormData(form);
        const candidate = {
          id: existing?.id,
          dayOfWeek: Number(fd.get('dayOfWeek')),
          startTime: String(fd.get('startTime') || ''),
          endTime: String(fd.get('endTime') || ''),
        };
        const hits = detectTimetableConflicts(timetable, candidate);
        if (hits.length > 0) {
          const items = hits
            .map((hit) => {
              const hc = courseMap.get(hit.courseId);
              return `<div>• ${escapeHtml(
                t('conflictWarning', { course: hc ? hc.code : t('general'), time: `${hit.startTime}–${hit.endTime}` })
              )}</div>`;
            })
            .join('');
          conflictBox.innerHTML = `<div class="banner banner-warning stack-sm">${icon('alert', 16)} <div>${items}</div></div>`;
        } else {
          conflictBox.innerHTML = '';
        }
      };

      ['#tt-day', '#tt-start', '#tt-end'].forEach((sel) => {
        form.querySelector(sel).addEventListener('change', checkConflicts);
      });
      checkConflicts();

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const startTime = String(fd.get('startTime'));
        const endTime = String(fd.get('endTime'));
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
          app.actions.toast(t('endTimeAfterStart'), 'error');
          return;
        }
        const entry = {
          id: existing?.id || generateId('tt'),
          courseId: String(fd.get('courseId') || ''),
          dayOfWeek: Number(fd.get('dayOfWeek')),
          startTime,
          endTime,
          type: String(fd.get('type') || 'lecture'),
          room: String(fd.get('room') || '').trim(),
          notes: '',
        };
        await app.actions.saveItem('timetable', entry);
        app.state.ui.planOutdated = true;
        app.actions.closeModal();
        app.actions.render();
      });
    },
  });
}

export function openTaskModal(app, existing = null) {
  const { courses } = app.state;
  const isEdit = Boolean(existing);
  const defaultDue = existing?.dueDate || addDays(toDateStr(), 3);

  const bodyHtml = `
    <form id="task-form" class="form-grid">
      <div class="field">
        <label for="tk-title">${escapeHtml(t('taskTitle'))} *</label>
        <input id="tk-title" name="title" class="input" required maxlength="140" value="${escapeHtml(existing?.title || '')}">
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tk-course">${escapeHtml(t('navCourses'))}</label>
          <select id="tk-course" name="courseId" class="select">
            <option value="">${escapeHtml(t('general'))}</option>
            ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="tk-type">${escapeHtml(t('taskType'))}</label>
          <select id="tk-type" name="type" class="select">
            <option value="exam" ${existing?.type === 'exam' ? 'selected' : ''}>${escapeHtml(t('typeExam'))}</option>
            <option value="assignment" ${!existing || existing?.type === 'assignment' ? 'selected' : ''}>${escapeHtml(t('typeAssignment'))}</option>
            <option value="project" ${existing?.type === 'project' ? 'selected' : ''}>${escapeHtml(t('typeProject'))}</option>
            <option value="quiz" ${existing?.type === 'quiz' ? 'selected' : ''}>${escapeHtml(t('typeQuiz'))}</option>
          </select>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tk-due">${escapeHtml(t('dueDate'))} *</label>
          <input id="tk-due" name="dueDate" type="date" class="input" required value="${escapeHtml(defaultDue)}">
        </div>
        <div class="field">
          <label for="tk-time">${escapeHtml(t('dueTime'))}</label>
          <input id="tk-time" name="dueTime" type="time" class="input" value="${escapeHtml(existing?.dueTime || '23:59')}">
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tk-prio">${escapeHtml(t('priority'))}</label>
          <select id="tk-prio" name="priority" class="select">
            <option value="high" ${existing?.priority === 'high' ? 'selected' : ''}>${escapeHtml(t('prioHigh'))}</option>
            <option value="medium" ${!existing || existing?.priority === 'medium' ? 'selected' : ''}>${escapeHtml(t('prioMedium'))}</option>
            <option value="low" ${existing?.priority === 'low' ? 'selected' : ''}>${escapeHtml(t('prioLow'))}</option>
          </select>
        </div>
        <div class="field">
          <label for="tk-diff">${escapeHtml(t('difficulty'))}</label>
          <select id="tk-diff" name="difficulty" class="select">
            ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${Number(existing?.difficulty || 3) === n ? 'selected' : ''}>${n} — ${escapeHtml(t('diffLabels')[n])}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tk-est">${escapeHtml(t('estimatedHours'))}</label>
          <input id="tk-est" name="estimatedHours" type="number" class="input" min="0.5" max="100" step="0.5" value="${escapeHtml(existing?.estimatedHours ?? 3)}">
        </div>
        <div class="field">
          <label for="tk-done-h">${escapeHtml(t('completedHours'))}</label>
          <input id="tk-done-h" name="completedHours" type="number" class="input" min="0" max="100" step="0.25" value="${escapeHtml(existing?.completedHours ?? 0)}">
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="tk-weight">${escapeHtml(t('weightPct'))}</label>
          <input id="tk-weight" name="weight" type="number" class="input" min="0" max="100" step="1" value="${escapeHtml(existing?.weight ?? '')}">
        </div>
        <div class="field">
          <label for="tk-score">${escapeHtml(t('score'))} / ${escapeHtml(t('maxScore'))}</label>
          <div style="display:flex;gap:6px">
            <input id="tk-score" name="score" type="number" class="input" step="0.5" placeholder="—" value="${escapeHtml(existing?.score ?? '')}">
            <input id="tk-max" name="maxScore" type="number" class="input" step="1" placeholder="100" value="${escapeHtml(existing?.maxScore ?? 100)}">
          </div>
        </div>
      </div>

      <div class="field">
        <label for="tk-notes">${escapeHtml(t('notesLabel'))}</label>
        <textarea id="tk-notes" name="notes" class="textarea" style="min-height:74px">${escapeHtml(existing?.notes || '')}</textarea>
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="task-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: isEdit ? t('editTask') : t('addTask'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      modalEl.querySelector('#task-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const rawScore = String(fd.get('score') ?? '').trim();
        const item = {
          id: existing?.id || generateId('tsk'),
          courseId: String(fd.get('courseId') || ''),
          title: String(fd.get('title') || '').trim(),
          type: String(fd.get('type') || 'assignment'),
          dueDate: String(fd.get('dueDate') || defaultDue),
          dueTime: String(fd.get('dueTime') || '23:59'),
          priority: String(fd.get('priority') || 'medium'),
          difficulty: Math.min(5, Math.max(1, Number(fd.get('difficulty')) || 3)),
          estimatedHours: Math.max(0.5, Number(fd.get('estimatedHours')) || 2),
          completedHours: Math.max(0, Number(fd.get('completedHours')) || 0),
          status: existing?.status || 'todo',
          weight: fd.get('weight') ? Number(fd.get('weight')) : null,
          score: rawScore !== '' ? Number(rawScore) : null,
          maxScore: Number(fd.get('maxScore')) || 100,
          notes: String(fd.get('notes') || '').trim(),
          createdAt: existing?.createdAt || new Date().toISOString(),
        };
        if (!item.title) return;
        await app.actions.saveTaskAndSync(item);
        app.actions.closeModal();
      });
    },
  });
}

function openAvailabilityModal(app) {
  const avail = normalizeAvailability(app.state.settingsMap.availability || DEFAULT_AVAILABILITY);
  const orderedDays = getOrderedDays(app.state.settingsMap.weekStart ?? 6);

  const renderWindowsForDay = (d) => {
    const wins = avail.days[d] || [];
    return wins
      .map(
        (w, i) => `
      <div class="window-row" data-day="${d}">
        <input type="time" class="input" data-role="start" value="${escapeHtml(w.start)}">
        <span>–</span>
        <input type="time" class="input" data-role="end" value="${escapeHtml(w.end)}">
        <button type="button" class="icon-btn icon-btn-sm" data-remove-win aria-label="${escapeHtml(t('delete'))}">${icon('x', 15)}</button>
      </div>`
      )
      .join('');
  };

  const bodyHtml = `
    <form id="avail-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label for="av-sess">${escapeHtml(t('sessionLength'))}</label>
          <input id="av-sess" name="sessionMinutes" type="number" class="input" min="20" max="120" step="5" value="${avail.sessionMinutes}">
        </div>
        <div class="field">
          <label for="av-break">${escapeHtml(t('breakLength'))}</label>
          <input id="av-break" name="breakMinutes" type="number" class="input" min="0" max="30" step="5" value="${avail.breakMinutes}">
        </div>
      </div>

      <div class="field">
        <label for="av-max">${escapeHtml(t('maxDailyHours'))}</label>
        <input id="av-max" name="maxDailyHours" type="number" class="input" min="1" max="14" step="0.5" value="${avail.maxDailyHours}">
      </div>

      <div class="stack-sm">
        <strong style="font-size:0.88rem">${escapeHtml(t('freeHoursPerDay'))}</strong>
        ${orderedDays
          .map(
            (d) => `
          <div class="card" style="padding:10px 12px" data-day-box="${d}">
            <div class="row-between">
              <strong>${escapeHtml(getDayName(d))}</strong>
              <button type="button" class="btn btn-sm btn-ghost" data-add-win="${d}">${escapeHtml(t('addWindow'))}</button>
            </div>
            <div class="day-windows" data-day-windows="${d}">${renderWindowsForDay(d)}</div>
          </div>`
          )
          .join('')}
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="avail-form" class="btn btn-primary">${icon('sparkles', 16)} ${escapeHtml(t('saveAvailability'))}</button>
  `;

  app.actions.openModal({
    title: t('availabilitySettings'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      const bindRemove = (scope) => {
        scope.querySelectorAll('[data-remove-win]').forEach((btn) => {
          btn.onclick = () => btn.closest('.window-row')?.remove();
        });
      };
      bindRemove(modalEl);

      modalEl.querySelectorAll('[data-add-win]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = btn.dataset.addWin;
          const wrap = modalEl.querySelector(`[data-day-windows="${d}"]`);
          // Pick a smart non-overlapping default after the latest existing window
          const existingEnds = [...wrap.querySelectorAll('[data-role="end"]')].map((el) => timeToMinutes(el.value));
          const maxEnd = existingEnds.length ? Math.max(...existingEnds) : 960; // 16:00
          const nextStartMin = maxEnd < 1260 ? Math.max(maxEnd + 30, 540) : 540;
          const nextEndMin = Math.min(1380, nextStartMin + 120);
          const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

          const div = document.createElement('div');
          div.className = 'window-row';
          div.dataset.day = d;
          div.innerHTML = `
            <input type="time" class="input" data-role="start" value="${toHHMM(nextStartMin)}">
            <span>–</span>
            <input type="time" class="input" data-role="end" value="${toHHMM(nextEndMin)}">
            <button type="button" class="icon-btn icon-btn-sm" data-remove-win aria-label="${escapeHtml(t('delete'))}">${icon('x', 15)}</button>
          `;
          wrap.appendChild(div);
          bindRemove(div);
        });
      });

      modalEl.querySelector('#avail-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const days = {};
        for (let d = 0; d < 7; d++) {
          const rows = [...modalEl.querySelectorAll(`[data-day-windows="${d}"] .window-row`)];
          const parsed = [];
          for (const row of rows) {
            const start = row.querySelector('[data-role="start"]').value;
            const end = row.querySelector('[data-role="end"]').value;
            if (!start || !end || timeToMinutes(end) <= timeToMinutes(start)) {
              app.actions.toast(t('invalidFreeWindow'), 'error');
              return;
            }
            parsed.push({ start, end });
          }
          days[d] = parsed;
        }
        const nextAvail = normalizeAvailability({
          sessionMinutes: Number(fd.get('sessionMinutes')),
          breakMinutes: Number(fd.get('breakMinutes')),
          maxDailyHours: Number(fd.get('maxDailyHours')),
          classBufferMinutes: avail.classBufferMinutes,
          days,
        });
        await app.actions.setSetting('availability', nextAvail);
        app.actions.closeModal();
        await app.actions.regenerateStudyPlan({ silent: false });
      });
    },
  });
}

function renderTimetableTab(container, app) {
  const { courses, timetable, settingsMap } = app.state;
  const orderedDays = getOrderedDays(settingsMap.weekStart ?? 6);
  const selectedDay = app.state.ui.selectedTimetableDay ?? new Date().getDay();
  const weekView = Boolean(app.state.ui.timetableWeekView);
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const renderClassRow = (cls) => {
    const c = courseMap.get(cls.courseId);
    const color = c?.color || '#4F46E5';
    const typeKey = cls.type === 'lab' ? 'typeLab' : cls.type === 'tutorial' ? 'typeTutorial' : 'typeLecture';
    const hasConflict = detectTimetableConflicts(timetable, cls).length > 0;
    return `
      <div class="session-row ${hasConflict ? 'is-missed' : ''}" style="--course-color:${escapeHtml(color)}">
        <div class="session-time">${escapeHtml(cls.startTime)}<br><span style="color:var(--text-muted);font-weight:500">${escapeHtml(cls.endTime)}</span></div>
        <div class="session-info">
          <div class="session-title" dir="auto">${escapeHtml(c ? `${c.code} · ${c.name}` : t('general'))}</div>
          <div class="session-sub">
            <span class="badge badge-neutral">${escapeHtml(t(typeKey))}</span>
            ${hasConflict ? `<span class="badge badge-danger">${escapeHtml(t('conflictCountBadge'))}</span>` : ''}
            ${cls.room ? `<span dir="auto">${escapeHtml(cls.room)}</span>` : ''}
          </div>
        </div>
        <div class="row-wrap" style="gap:4px">
          ${
            c
              ? `<button class="btn btn-sm btn-secondary" data-checkin-course="${escapeHtml(c.id)}" data-checkin-status="present" data-checkin-tt="${escapeHtml(cls.id)}">${escapeHtml(t('checkInPresent'))}</button>`
              : ''
          }
          <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('edit'))}" data-edit-tt="${escapeHtml(cls.id)}">${icon('edit', 15)}</button>
          <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}" data-delete-tt="${escapeHtml(cls.id)}">${icon('trash', 15)}</button>
        </div>
      </div>`;
  };

  const dayClasses = timetable
    .filter((tt) => Number(tt.dayOfWeek) === Number(selectedDay))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const contentHtml = weekView
    ? `<div class="stack-md">
        ${orderedDays
          .map((d) => {
            const list = timetable
              .filter((tt) => Number(tt.dayOfWeek) === d)
              .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
            if (list.length === 0) return '';
            return `
              <section class="card stack-sm">
                <div class="row-between">
                  <strong>${escapeHtml(getDayName(d))}</strong>
                  <span class="badge badge-neutral">${list.length}</span>
                </div>
                ${list.map(renderClassRow).join('')}
              </section>`;
          })
          .filter(Boolean)
          .join('') || `<div class="empty-state"><div class="empty-icon">${icon('calendar', 24)}</div><h3>${escapeHtml(t('timetableTitle'))}</h3><p>${escapeHtml(t('noClassesDay'))}</p></div>`}
      </div>`
    : `<div class="day-strip" role="tablist">
        ${orderedDays
          .map((d) => {
            const count = timetable.filter((tt) => Number(tt.dayOfWeek) === d).length;
            return `
              <button class="day-pill ${Number(selectedDay) === d ? 'active' : ''}" role="tab" aria-selected="${Number(selectedDay) === d}" data-select-day="${d}">
                <span>${escapeHtml(getDayName(d, true))}</span>
                ${count > 0 ? '<span class="day-dot"></span>' : '<span style="height:9px"></span>'}
              </button>`;
          })
          .join('')}
      </div>

      <div class="stack-sm">
        ${
          dayClasses.length === 0
            ? `<div class="empty-state">
                <div class="empty-icon">${icon('calendar', 24)}</div>
                <h3>${escapeHtml(getDayName(selectedDay))}</h3>
                <p>${escapeHtml(t('noClassesDay'))}</p>
                <button class="btn btn-secondary" data-action="add-class">${icon('plus', 15)} ${escapeHtml(t('addClass'))}</button>
              </div>`
            : dayClasses.map(renderClassRow).join('')
        }
      </div>`;

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('timetableTitle'))}</h2>
      <div class="row-wrap">
        <button class="btn btn-secondary" data-action="toggle-week-view">${escapeHtml(weekView ? t('dayViewBtn') : t('weekOverviewBtn'))}</button>
        <button class="btn btn-primary" data-action="add-class">${icon('plus', 16)} ${escapeHtml(t('addClass'))}</button>
      </div>
    </div>
    ${contentHtml}
  `;

  container.querySelector('[data-action="toggle-week-view"]')?.addEventListener('click', () => {
    app.state.ui.timetableWeekView = !weekView;
    app.actions.render();
  });

  container.querySelectorAll('[data-select-day]').forEach((b) => {
    b.addEventListener('click', () => {
      app.state.ui.selectedTimetableDay = Number(b.dataset.selectDay);
      app.actions.render();
    });
  });
  container.querySelectorAll('[data-action="add-class"]').forEach((b) => {
    b.addEventListener('click', () => openTimetableModal(app, null, selectedDay));
  });
  container.querySelectorAll('[data-edit-tt]').forEach((b) => {
    b.addEventListener('click', () => {
      const entry = timetable.find((x) => x.id === b.dataset.editTt);
      if (entry) openTimetableModal(app, entry);
    });
  });
  container.querySelectorAll('[data-delete-tt]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      app.state.ui.planOutdated = true;
      await app.actions.deleteItem('timetable', b.dataset.deleteTt);
    });
  });
  container.querySelectorAll('[data-checkin-course]').forEach((b) => {
    b.addEventListener('click', () => app.actions.quickLogAttendance(b.dataset.checkinCourse, b.dataset.checkinStatus, b.dataset.checkinTt));
  });
}

function openManualSessionModal(app) {
  const { courses, tasks } = app.state;
  const todayStr = toDateStr();

  const bodyHtml = `
    <form id="manual-sess-form" class="form-grid">
      <div class="field">
        <label for="ms-title">${escapeHtml(t('taskTitle'))} *</label>
        <input id="ms-title" name="title" class="input" required maxlength="120" placeholder="${escapeHtml(t('navAutoPlan'))}">
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="ms-course">${escapeHtml(t('navCourses'))}</label>
          <select id="ms-course" name="courseId" class="select">
            <option value="">${escapeHtml(t('general'))}</option>
            ${courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="ms-task">${escapeHtml(t('linkTask'))}</label>
          <select id="ms-task" name="taskId" class="select">
            <option value="">${escapeHtml(t('none'))}</option>
            ${tasks
              .filter((tk) => tk.status !== 'done')
              .map((tk) => `<option value="${escapeHtml(tk.id)}">${escapeHtml(tk.title)}</option>`)
              .join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="ms-date">${escapeHtml(t('sessionDate'))} *</label>
        <input id="ms-date" name="date" type="date" class="input" required value="${escapeHtml(todayStr)}">
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="ms-start">${escapeHtml(t('startTime'))} *</label>
          <input id="ms-start" name="startTime" type="time" class="input" required value="17:00">
        </div>
        <div class="field">
          <label for="ms-end">${escapeHtml(t('endTime'))} *</label>
          <input id="ms-end" name="endTime" type="time" class="input" required value="18:00">
        </div>
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="manual-sess-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: t('manualSessionTitle'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      const taskSel = modalEl.querySelector('#ms-task');
      const courseSel = modalEl.querySelector('#ms-course');
      const titleInput = modalEl.querySelector('#ms-title');

      taskSel.addEventListener('change', () => {
        const tk = tasks.find((x) => x.id === taskSel.value);
        if (tk) {
          if (tk.courseId) courseSel.value = tk.courseId;
          if (!titleInput.value.trim()) titleInput.value = tk.title;
        }
      });

      modalEl.querySelector('#manual-sess-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const startTime = String(fd.get('startTime') || '');
        const endTime = String(fd.get('endTime') || '');
        const dur = timeToMinutes(endTime) - timeToMinutes(startTime);
        if (dur <= 0) {
          app.actions.toast(t('endTimeAfterStart'), 'error');
          return;
        }
        const sess = {
          id: generateId('sess'),
          courseId: String(fd.get('courseId') || ''),
          taskId: String(fd.get('taskId') || ''),
          title: String(fd.get('title') || '').trim(),
          date: String(fd.get('date') || todayStr),
          startTime,
          endTime,
          durationMinutes: dur,
          status: 'planned',
          autoGenerated: false,
          rescheduledFrom: null,
          actualMinutes: 0,
          createdAt: new Date().toISOString(),
        };
        if (!sess.title) return;
        await app.actions.saveItem('studySessions', sess);
        app.actions.toast(t('manualSessionSaved'));
        app.actions.closeModal();
      });
    },
  });
}

function renderAutoPlanTab(container, app) {
  const { courses, studySessions, ui } = app.state;
  const lang = getLang();
  const todayStr = toDateStr();
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const warnings = ui.lastPlanWarnings || [];

  // Group sessions by date (today & future first, excluding missed from active totals)
  const upcoming = studySessions
    .filter((s) => s.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date) || timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const recentPast = studySessions
    .filter((s) => s.date < todayStr && (s.status === 'missed' || s.status === 'completed' || s.status === 'planned'))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const grouped = new Map();
  for (const s of upcoming) {
    if (!grouped.has(s.date)) grouped.set(s.date, []);
    grouped.get(s.date).push(s);
  }

  const staleBannerHtml = ui.planOutdated
    ? `<div class="banner banner-info" style="margin-bottom:14px;justify-content:space-between;align-items:center;flex-wrap:wrap">
        <span>${icon('sparkles', 16)} ${escapeHtml(t('planOutdatedBanner'))}</span>
        <button class="btn btn-sm btn-primary" data-action="regenerate-plan">${icon('refresh', 14)} ${escapeHtml(t('updatePlanNow'))}</button>
      </div>`
    : '';

  const warningsHtml =
    warnings.length > 0
      ? `<div class="banner banner-warning stack-sm" style="margin-bottom:14px">
          <strong>${icon('alert', 16)} ${escapeHtml(t('capacityWarningTitle'))}</strong>
          ${warnings
            .map(
              (w) =>
                `<div>• ${escapeHtml(
                  t('capacityWarningItem', {
                    title: w.title,
                    date: w.dueDate,
                    shortfall: formatDurationCompact(w.shortfallMinutes, lang),
                  })
                )}</div>`
            )
            .join('')}
        </div>`
      : '';

  const daysHtml =
    grouped.size === 0
      ? `<div class="empty-state">
          <div class="empty-icon">${icon('sparkles', 26)}</div>
          <h3>${escapeHtml(t('autoPlanTitle'))}</h3>
          <p>${escapeHtml(t('noSessionsPlanned'))}</p>
          <div class="row-wrap">
            <button class="btn btn-primary" data-action="regenerate-plan">${icon('sparkles', 16)} ${escapeHtml(t('regeneratePlan'))}</button>
            <button class="btn btn-secondary" data-action="add-manual-session">${icon('plus', 16)} ${escapeHtml(t('addManualSession'))}</button>
          </div>
        </div>`
      : [...grouped.entries()]
          .map(([dateStr, list]) => {
            const totalMin = list
              .filter((x) => x.status !== 'missed')
              .reduce((s, x) => s + (Number(x.durationMinutes) || 0), 0);
            return `
              <section class="card stack-sm">
                <div class="row-between">
                  <strong>${escapeHtml(formatRelativeDate(dateStr, todayStr))} <span style="color:var(--text-muted);font-weight:500">(${escapeHtml(dateStr)})</span></strong>
                  <span class="badge badge-primary">${escapeHtml(formatDurationCompact(totalMin, lang))}</span>
                </div>
                ${list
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
                            ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>` : ''}
                            <span>${formatDurationCompact(sess.durationMinutes, lang)}</span>
                            ${!sess.autoGenerated ? `<span class="badge badge-accent">${escapeHtml(t('manualTag'))}</span>` : ''}
                            ${sess.rescheduledFrom ? `<span class="badge badge-warning">${escapeHtml(t('rescheduledTag', { date: formatRelativeDate(sess.rescheduledFrom, todayStr) }))}</span>` : ''}
                          </div>
                        </div>
                        <div class="row-wrap" style="gap:4px">
                          ${
                            isMissed
                              ? `<span class="badge badge-danger">${escapeHtml(t('missed'))}</span>`
                              : !isDone
                                ? `<button class="btn btn-sm btn-primary" aria-label="${escapeHtml(t('startFocus'))}: ${escapeHtml(sess.title)}" title="${escapeHtml(t('startFocus'))}" data-focus-session="${escapeHtml(sess.id)}">${icon('play', 14)}</button>
                                   <button class="btn btn-sm btn-secondary" aria-label="${escapeHtml(t('markDone'))}: ${escapeHtml(sess.title)}" title="${escapeHtml(t('markDone'))}" data-complete-session="${escapeHtml(sess.id)}">${icon('check', 14)}</button>`
                                : `<span class="badge badge-success">${escapeHtml(t('completed'))}</span>`
                          }
                          <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}: ${escapeHtml(sess.title)}" data-delete-session="${escapeHtml(sess.id)}">${icon('trash', 14)}</button>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </section>`;
          })
          .join('');

  const pastHtml =
    recentPast.length > 0
      ? `<section class="card stack-sm" style="margin-top:14px">
          <strong style="color:var(--text-muted);font-size:0.86rem">${escapeHtml(t('yesterday'))} / ${escapeHtml(t('missed'))}</strong>
          ${recentPast
            .map((sess) => {
              const c = courseMap.get(sess.courseId);
              const color = c?.color || '#4F46E5';
              const isMissedOrPast = sess.status === 'missed' || sess.status === 'planned';
              return `
                <div class="session-row ${isMissedOrPast ? 'is-missed' : 'is-done'}" style="--course-color:${escapeHtml(color)}">
                  <div class="session-time">${escapeHtml(sess.date)}<br>${escapeHtml(sess.startTime)}</div>
                  <div class="session-info">
                    <div class="session-title">${escapeHtml(sess.title)}</div>
                    <div class="session-sub">
                      <span class="badge ${isMissedOrPast ? 'badge-danger' : 'badge-success'}">${escapeHtml(t(isMissedOrPast ? 'missed' : 'completed'))}</span>
                    </div>
                  </div>
                </div>`;
            })
            .join('')}
        </section>`
      : '';

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2 class="section-title">${escapeHtml(t('autoPlanTitle'))}</h2>
        <p style="margin:3px 0 0;font-size:0.84rem;color:var(--text-muted)">${escapeHtml(t('autoPlanSub'))}</p>
      </div>
      <div class="row-wrap">
        <button class="btn btn-secondary" data-action="add-manual-session">${icon('plus', 16)} ${escapeHtml(t('addManualSession'))}</button>
        <button class="btn btn-secondary" data-action="edit-availability">${icon('settings', 16)} ${escapeHtml(t('availabilitySettings'))}</button>
        <button class="btn btn-primary" data-action="regenerate-plan">${icon('sparkles', 16)} ${escapeHtml(t('regeneratePlan'))}</button>
      </div>
    </div>

    ${staleBannerHtml}
    ${warningsHtml}
    <div class="stack-md">${daysHtml}</div>
    ${pastHtml}
  `;

  container.querySelectorAll('[data-action="regenerate-plan"]').forEach((b) =>
    b.addEventListener('click', () => app.actions.regenerateStudyPlan({ silent: false }))
  );
  container.querySelectorAll('[data-action="add-manual-session"]').forEach((b) =>
    b.addEventListener('click', () => openManualSessionModal(app))
  );
  container.querySelector('[data-action="edit-availability"]')?.addEventListener('click', () => openAvailabilityModal(app));
  container.querySelectorAll('[data-focus-session]').forEach((b) => {
    b.addEventListener('click', () => {
      const sess = studySessions.find((s) => s.id === b.dataset.focusSession);
      if (sess) app.actions.startFocusForSession(sess);
    });
  });
  container.querySelectorAll('[data-complete-session]').forEach((b) => {
    b.addEventListener('click', () => app.actions.completeStudySession(b.dataset.completeSession));
  });
  container.querySelectorAll('[data-delete-session]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteItem('studySessions', b.dataset.deleteSession);
    });
  });
}

function renderTasksTab(container, app) {
  const { courses, tasks, ui } = app.state;
  const lang = getLang();
  const filterStatus = ui.taskFilterStatus || 'pending';
  const filterCourse = ui.taskFilterCourse || '';
  const sortBy = ui.taskSortBy || 'due';
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const prioRank = { high: 3, medium: 2, low: 1 };

  const filtered = tasks
    .filter((tk) => {
      if (filterStatus === 'pending' && tk.status === 'done') return false;
      if (filterStatus === 'done' && tk.status !== 'done') return false;
      if (filterCourse && tk.courseId !== filterCourse) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'difficulty') {
        return (Number(b.difficulty) || 3) - (Number(a.difficulty) || 3) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      }
      if (sortBy === 'priority') {
        return (prioRank[b.priority] || 2) - (prioRank[a.priority] || 2) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      }
      return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    });

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('tasksTitle'))}</h2>
      <button class="btn btn-primary" data-action="add-task">${icon('plus', 16)} ${escapeHtml(t('addTask'))}</button>
    </div>

    <div class="filter-bar">
      <button class="chip-btn ${filterStatus === 'pending' ? 'active' : ''}" data-filter-status="pending">${escapeHtml(t('filterPending'))}</button>
      <button class="chip-btn ${filterStatus === 'all' ? 'active' : ''}" data-filter-status="all">${escapeHtml(t('filterAll'))}</button>
      <button class="chip-btn ${filterStatus === 'done' ? 'active' : ''}" data-filter-status="done">${escapeHtml(t('filterDone'))}</button>
      <select class="select" style="width:auto;min-height:36px;padding:4px 10px;font-size:0.84rem" data-filter-course aria-label="${escapeHtml(t('allCourses'))}">
        <option value="">${escapeHtml(t('allCourses'))}</option>
        ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${filterCourse === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
      </select>
      <select class="select" style="width:auto;min-height:36px;padding:4px 10px;font-size:0.84rem" data-sort-tasks aria-label="${escapeHtml(t('sortByLabel'))}">
        <option value="due" ${sortBy === 'due' ? 'selected' : ''}>${escapeHtml(t('sortByLabel'))}: ${escapeHtml(t('sortDue'))}</option>
        <option value="priority" ${sortBy === 'priority' ? 'selected' : ''}>${escapeHtml(t('sortByLabel'))}: ${escapeHtml(t('sortPriority'))}</option>
        <option value="difficulty" ${sortBy === 'difficulty' ? 'selected' : ''}>${escapeHtml(t('sortByLabel'))}: ${escapeHtml(t('sortDifficulty'))}</option>
      </select>
    </div>

    <div class="stack-sm">
      ${
        filtered.length === 0
          ? `<div class="empty-state">
              <div class="empty-icon">${icon('checkSquare', 24)}</div>
              <h3>${escapeHtml(t('noTasksYet'))}</h3>
              <button class="btn btn-primary" data-action="add-task">${icon('plus', 16)} ${escapeHtml(t('addTask'))}</button>
            </div>`
          : filtered
              .map((tk) => {
                const c = courseMap.get(tk.courseId);
                const color = c?.color || '#4F46E5';
                const isDone = tk.status === 'done';
                const cd = formatCountdown(tk.dueDate, tk.dueTime);
                const cdCls = isDone
                  ? 'badge-success'
                  : cd.urgency === 'overdue'
                    ? 'badge-danger'
                    : cd.urgency === 'urgent'
                      ? 'badge-warning'
                      : 'badge-primary';
                const typeKey = { exam: 'typeExam', assignment: 'typeAssignment', project: 'typeProject', quiz: 'typeQuiz' }[tk.type] || 'typeAssignment';
                const est = Number(tk.estimatedHours) || 0;
                const done = Number(tk.completedHours) || 0;
                const pct = est > 0 ? Math.min(100, Math.round((done / est) * 100)) : 0;

                return `
                  <article class="session-row ${isDone ? 'is-done' : ''}" style="--course-color:${escapeHtml(color)}; align-items:flex-start">
                    <button class="task-check-btn ${isDone ? 'checked' : ''}" aria-label="${escapeHtml(t('markDone'))}" data-toggle-task="${escapeHtml(tk.id)}">${icon('check', 15)}</button>
                    <div class="session-info">
                      <div class="row-between" style="flex-wrap:wrap;gap:6px">
                        <div class="session-title ${isDone ? 'task-title-done' : ''}" dir="auto">${escapeHtml(tk.title)}</div>
                        <span class="badge ${cdCls}">${escapeHtml(isDone ? t('completed') : cd.label)}</span>
                      </div>
                      <div class="session-sub" style="margin-top:4px">
                        ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>` : ''}
                        <span class="badge badge-neutral">${escapeHtml(t(typeKey))}</span>
                        <span>${escapeHtml(tk.dueDate)} ${escapeHtml(tk.dueTime || '')}</span>
                        <span>★ ${tk.difficulty}/5</span>
                        ${tk.score !== null && tk.score !== undefined ? `<span class="badge badge-accent">${tk.score}/${tk.maxScore || 100}</span>` : ''}
                      </div>
                      ${
                        est > 0
                          ? `<div style="margin-top:8px;display:flex;align-items:center;gap:8px">
                              <div class="progress-track" style="flex:1;height:6px"><div class="progress-fill ${isDone ? 'success' : ''}" style="width:${pct}%"></div></div>
                              <span style="font-size:0.75rem;color:var(--text-muted)">${escapeHtml(formatDurationCompact(done * 60, lang))} / ${escapeHtml(formatDurationCompact(est * 60, lang))}</span>
                            </div>`
                          : ''
                      }
                    </div>
                    <div class="row-wrap" style="gap:2px">
                      ${!isDone ? `<button class="btn btn-sm btn-ghost" title="${escapeHtml(t('logHalfHour'))}" data-bump-task="${escapeHtml(tk.id)}">${escapeHtml(t('logHalfHour'))}</button>` : ''}
                      ${!isDone ? `<button class="icon-btn icon-btn-sm" title="${escapeHtml(t('startFocus'))}" aria-label="${escapeHtml(t('startFocus'))}: ${escapeHtml(tk.title)}" data-focus-task="${escapeHtml(tk.id)}">${icon('play', 15)}</button>` : ''}
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('edit'))}: ${escapeHtml(tk.title)}" data-edit-task="${escapeHtml(tk.id)}">${icon('edit', 15)}</button>
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}: ${escapeHtml(tk.title)}" data-delete-task="${escapeHtml(tk.id)}">${icon('trash', 15)}</button>
                    </div>
                  </article>`;
              })
              .join('')
      }
    </div>
  `;

  container.querySelectorAll('[data-action="add-task"]').forEach((b) => b.addEventListener('click', () => openTaskModal(app)));
  container.querySelectorAll('[data-filter-status]').forEach((b) => {
    b.addEventListener('click', () => {
      app.state.ui.taskFilterStatus = b.dataset.filterStatus;
      app.actions.render();
    });
  });
  container.querySelector('[data-filter-course]')?.addEventListener('change', (e) => {
    app.state.ui.taskFilterCourse = e.target.value;
    app.actions.render();
  });
  container.querySelector('[data-sort-tasks]')?.addEventListener('change', (e) => {
    app.state.ui.taskSortBy = e.target.value;
    app.actions.render();
  });
  container.querySelectorAll('[data-toggle-task]').forEach((b) =>
    b.addEventListener('click', () => app.actions.toggleTaskStatus(b.dataset.toggleTask))
  );
  container.querySelectorAll('[data-bump-task]').forEach((b) => {
    b.addEventListener('click', async () => {
      const tk = tasks.find((x) => x.id === b.dataset.bumpTask);
      if (!tk) return;
      const nextDone = Math.round(((Number(tk.completedHours) || 0) + 0.5) * 100) / 100;
      await app.actions.saveTaskAndSync({
        ...tk,
        completedHours: nextDone,
        status: tk.status === 'todo' ? 'in_progress' : tk.status,
      });
    });
  });
  container.querySelectorAll('[data-focus-task]').forEach((b) => {
    b.addEventListener('click', () => {
      const tk = tasks.find((x) => x.id === b.dataset.focusTask);
      if (tk) app.actions.startFocusForTask(tk);
    });
  });
  container.querySelectorAll('[data-edit-task]').forEach((b) => {
    b.addEventListener('click', () => {
      const tk = tasks.find((x) => x.id === b.dataset.editTask);
      if (tk) openTaskModal(app, tk);
    });
  });
  container.querySelectorAll('[data-delete-task]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteTaskAndSessions(b.dataset.deleteTask);
    });
  });
}

export function renderScheduleView(container, app) {
  const activeTab = app.state.subtab || 'plan';

  container.innerHTML = `
    <div class="subtabs" role="tablist">
      <button class="subtab-btn ${activeTab === 'plan' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'plan'}" data-subtab="plan">
        ${icon('sparkles', 16)} ${escapeHtml(t('navAutoPlan'))}
      </button>
      <button class="subtab-btn ${activeTab === 'timetable' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'timetable'}" data-subtab="timetable">
        ${icon('calendar', 16)} ${escapeHtml(t('navTimetable'))}
      </button>
      <button class="subtab-btn ${activeTab === 'tasks' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'tasks'}" data-subtab="tasks">
        ${icon('checkSquare', 16)} ${escapeHtml(t('navTasks'))}
      </button>
    </div>
    <div id="schedule-tab-body"></div>
  `;

  container.querySelectorAll('[data-subtab]').forEach((b) => {
    b.addEventListener('click', () => app.actions.navigate('schedule', b.dataset.subtab));
  });

  const body = container.querySelector('#schedule-tab-body');
  if (activeTab === 'timetable') renderTimetableTab(body, app);
  else if (activeTab === 'tasks') renderTasksTab(body, app);
  else renderAutoPlanTab(body, app);
}
