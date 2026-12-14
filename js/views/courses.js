/**
 * Courses View & Course Add/Edit Modal.
 */

import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { computeCourseAttendance } from '../attendance.js';
import { COURSE_COLORS, escapeHtml, generateId, hexToRgba } from '../utils.js';

export function openCourseModal(app, existing = null) {
  const isEdit = Boolean(existing);
  const selectedColor = existing?.color || COURSE_COLORS[app.state.courses.length % COURSE_COLORS.length];

  const bodyHtml = `
    <form id="course-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label for="c-code">${escapeHtml(t('courseCode'))} *</label>
          <input id="c-code" name="code" class="input" required maxlength="20" placeholder="CS201" value="${escapeHtml(existing?.code || '')}">
        </div>
        <div class="field">
          <label for="c-credits">${escapeHtml(t('credits'))}</label>
          <input id="c-credits" name="credits" type="number" class="input" min="0" max="12" step="0.5" value="${escapeHtml(existing?.credits ?? 3)}">
        </div>
      </div>

      <div class="field">
        <label for="c-name">${escapeHtml(t('courseName'))} *</label>
        <input id="c-name" name="name" class="input" dir="auto" required maxlength="100" value="${escapeHtml(existing?.name || '')}">
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="c-instructor">${escapeHtml(t('instructor'))}</label>
          <input id="c-instructor" name="instructor" class="input" maxlength="80" value="${escapeHtml(existing?.instructor || '')}">
        </div>
        <div class="field">
          <label for="c-room">${escapeHtml(t('room'))}</label>
          <input id="c-room" name="room" class="input" maxlength="50" value="${escapeHtml(existing?.room || '')}">
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label for="c-diff">${escapeHtml(t('difficulty'))}</label>
          <select id="c-diff" name="difficulty" class="select">
            ${[1, 2, 3, 4, 5]
              .map(
                (n) =>
                  `<option value="${n}" ${Number(existing?.difficulty || 3) === n ? 'selected' : ''}>${n} — ${escapeHtml(t('diffLabels')[n])}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="c-att">${escapeHtml(t('targetAttendance'))}</label>
          <input id="c-att" name="targetAttendance" type="number" class="input" min="10" max="100" value="${escapeHtml(existing?.targetAttendance ?? 75)}">
        </div>
      </div>

      <div class="field">
        <label for="c-grade">${escapeHtml(t('currentGrade'))}</label>
        <input id="c-grade" name="currentGrade" class="input" placeholder="${escapeHtml(t('placeholderCourseGrade'))}" value="${escapeHtml(existing?.currentGrade || '')}">
      </div>

      <div class="field">
        <label>${escapeHtml(t('color'))}</label>
        <input type="hidden" id="c-color" name="color" value="${escapeHtml(selectedColor)}">
        <div class="color-swatches">
          ${COURSE_COLORS.map(
            (hex) =>
              `<button type="button" class="swatch-btn ${hex === selectedColor ? 'selected' : ''}" style="background:${hex}" data-swatch="${hex}" aria-label="${hex}" aria-pressed="${hex === selectedColor}"></button>`
          ).join('')}
        </div>
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="course-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: isEdit ? t('editCourse') : t('addCourse'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      const colorInput = modalEl.querySelector('#c-color');
      modalEl.querySelectorAll('[data-swatch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          colorInput.value = btn.dataset.swatch;
          modalEl.querySelectorAll('[data-swatch]').forEach((b) => {
            b.classList.remove('selected');
            b.setAttribute('aria-pressed', 'false');
          });
          btn.classList.add('selected');
          btn.setAttribute('aria-pressed', 'true');
        });
      });

      modalEl.querySelector('#course-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const now = new Date().toISOString();
        const item = {
          id: existing?.id || generateId('crs'),
          code: String(fd.get('code') || '').trim().toUpperCase(),
          name: String(fd.get('name') || '').trim(),
          instructor: String(fd.get('instructor') || '').trim(),
          room: String(fd.get('room') || '').trim(),
          credits: Math.max(0, Number(fd.get('credits')) || 0),
          difficulty: Math.min(5, Math.max(1, Number(fd.get('difficulty')) || 3)),
          targetAttendance: Math.min(100, Math.max(10, Number(fd.get('targetAttendance')) || 75)),
          currentGrade: String(fd.get('currentGrade') || '').trim(),
          color: String(fd.get('color') || selectedColor),
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
        if (!item.code || !item.name) return;
        await app.actions.saveItem('courses', item);
        await app.actions.setSetting('onboardingDismissed', true);
        app.actions.closeModal();
      });
    },
  });
}

export function renderCoursesView(container, app) {
  const { courses, tasks, flashcards, notes, attendance } = app.state;

  const listHtml =
    courses.length === 0
      ? `
      <div class="empty-state">
        <div class="empty-icon">${icon('book', 26)}</div>
        <h3>${escapeHtml(t('noCoursesYet'))}</h3>
        <p>${escapeHtml(t('noCoursesHint'))}</p>
        <div class="row-wrap">
          <button class="btn btn-primary" data-action="add-course">${icon('plus', 16)} ${escapeHtml(t('addCourse'))}</button>
          <button class="btn btn-secondary" data-action="load-sample">${icon('sparkles', 16)} ${escapeHtml(t('loadSampleBtn'))}</button>
        </div>
      </div>
    `
      : `
      <div class="grid-2">
        ${courses
          .map((c) => {
            const pendingTasks = tasks.filter((tk) => tk.courseId === c.id && tk.status !== 'done').length;
            const cardCount = flashcards.filter((fc) => fc.courseId === c.id).length;
            const noteCount = notes.filter((nt) => nt.courseId === c.id).length;
            const att = computeCourseAttendance(c, attendance);
            const attBadge =
              att.status === 'danger'
                ? 'badge-danger'
                : att.status === 'warning'
                  ? 'badge-warning'
                  : 'badge-success';

            return `
              <article class="card course-card" style="--course-color:${escapeHtml(c.color)}">
                <div class="row-between" style="align-items:flex-start">
                  <div>
                    <span class="course-chip" style="background:${hexToRgba(c.color, 0.14)};color:${escapeHtml(c.color)}">${escapeHtml(c.code)}</span>
                    <h3 style="margin:6px 0 2px;font-size:1.04rem">${escapeHtml(c.name)}</h3>
                  </div>
                  <div class="row-wrap" style="gap:2px">
                    <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('edit'))}" data-edit-course="${escapeHtml(c.id)}">${icon('edit', 16)}</button>
                    <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}" data-delete-course="${escapeHtml(c.id)}">${icon('trash', 16)}</button>
                  </div>
                </div>

                <div class="course-meta">
                  ${c.instructor ? `<span dir="auto">${escapeHtml(c.instructor)}</span>` : ''}
                  ${c.room ? `<span dir="auto">${escapeHtml(c.room)}</span>` : ''}
                  <span>${escapeHtml(t('creditsShort', { n: c.credits }))}</span>
                  <span>${escapeHtml(t('difficulty'))}: ${c.difficulty}/5</span>
                </div>

                <div class="row-wrap" style="margin-top:12px">
                  <button type="button" class="badge badge-neutral" style="border:none" data-jump-course="${escapeHtml(c.id)}" data-jump-dest="tasks">${pendingTasks} ${escapeHtml(t('navTasks'))}</button>
                  <button type="button" class="badge badge-neutral" style="border:none" data-jump-course="${escapeHtml(c.id)}" data-jump-dest="flashcards">${cardCount} ${escapeHtml(t('navFlashcards'))}</button>
                  <button type="button" class="badge badge-neutral" style="border:none" data-jump-course="${escapeHtml(c.id)}" data-jump-dest="notes">${noteCount} ${escapeHtml(t('navNotes'))}</button>
                  ${att.countedTotal > 0 ? `<button type="button" class="badge ${attBadge}" style="border:none" data-jump-course="${escapeHtml(c.id)}" data-jump-dest="attendance">${att.percent}% ${escapeHtml(t('navAttendance'))}</button>` : ''}
                  ${c.currentGrade ? `<span class="badge badge-primary">${escapeHtml(c.currentGrade)}</span>` : ''}
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('coursesTitle'))}</h2>
      <button class="btn btn-primary" data-action="add-course">${icon('plus', 16)} ${escapeHtml(t('addCourse'))}</button>
    </div>
    ${listHtml}
  `;

  container.querySelectorAll('[data-action="add-course"]').forEach((b) => b.addEventListener('click', () => openCourseModal(app)));
  container.querySelector('[data-action="load-sample"]')?.addEventListener('click', () => app.actions.loadSampleSemester());

  container.querySelectorAll('[data-edit-course]').forEach((b) => {
    b.addEventListener('click', () => {
      const c = courses.find((x) => x.id === b.dataset.editCourse);
      if (c) openCourseModal(app, c);
    });
  });

  container.querySelectorAll('[data-delete-course]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('deleteCourseCascadeConfirm'))) return;
      await app.actions.deleteCourseCascade(b.dataset.deleteCourse);
    });
  });

  container.querySelectorAll('[data-jump-course]').forEach((b) => {
    b.addEventListener('click', () => {
      const cid = b.dataset.jumpCourse;
      const dest = b.dataset.jumpDest;
      if (dest === 'tasks') {
        app.state.ui.taskFilterCourse = cid;
        app.actions.navigate('schedule', 'tasks');
      } else if (dest === 'flashcards') {
        app.state.ui.fcFilterCourse = cid;
        app.actions.navigate('tools', 'flashcards');
      } else if (dest === 'notes') {
        app.state.ui.noteFilterCourse = cid;
        app.actions.navigate('tools', 'notes');
      } else if (dest === 'attendance') {
        app.actions.navigate('insights', 'attendance');
      }
    });
  });
}
