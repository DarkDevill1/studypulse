/**
 * Insights & Utilities Hub with 4 sub-tabs:
 *  1. Progress Charts (Weekly bar chart, Course donut, Flashcard mastery, 28-day heatmap)
 *  2. GPA Calculator (Semester & Cumulative GPA, What-If simulator, Editable Grading Scale + Presets)
 *  3. Attendance Tracker (Per-course health bars, Safe-to-Miss / Need-to-Attend advisor, quick log)
 *  4. Settings & Backup (Theme, Language AR/EN, Week start, JSON Export/Import, PWA Install, Reset)
 */

import { validateBackupPayload } from '../db.js';
import { t, getLang, getDayName } from '../i18n.js';
import { icon } from '../icons.js';
import { computeStudyStreak, drawWeeklyStudyChart, renderCourseDistributionHtml, renderHeatmapHtml } from '../charts.js';
import { summarizeDeckStats } from '../sm2.js';
import { calculateGpa, getDefaultGradingScale, GRADING_SCALE_PRESETS, normalizeScale } from '../gpa.js';
import { computeOverallAttendance } from '../attendance.js';
import { debounce, escapeHtml, formatDurationCompact, generateId, hexToRgba, toDateStr } from '../utils.js';

let activeChartResizeObserver = null;

function renderChartsTab(container, app) {
  const { courses, tasks, studySessions, focusLogs, flashcards } = app.state;
  const lang = getLang();
  const todayStr = toDateStr();

  const streak = computeStudyStreak({ focusLogs, studySessions, todayStr });
  const totalFocusMin = focusLogs
    .filter((l) => l.mode !== 'short_break' && l.mode !== 'long_break')
    .reduce((s, l) => s + (Number(l.actualMinutes) || 0), 0);
  const doneTasks = tasks.filter((tk) => tk.status === 'done').length;
  const taskPct = tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 0;
  const fcStats = summarizeDeckStats(flashcards, todayStr);

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('chartsTitle'))}</h2>
    </div>

    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('streakLabel'))}</span>
        <span class="stat-value">${streak}</span>
        <span class="stat-sub">${escapeHtml(t('daysShort', { n: streak }))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('totalFocusAll'))}</span>
        <span class="stat-value">${escapeHtml(formatDurationCompact(totalFocusMin, lang))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('taskCompletionTitle'))}</span>
        <span class="stat-value">${taskPct}%</span>
        <span class="stat-sub">${doneTasks} / ${tasks.length}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('flashcardMasteryTitle'))}</span>
        <span class="stat-value">${fcStats.mastered}/${fcStats.total}</span>
        <span class="stat-sub">${escapeHtml(t('masteryMastered'))}</span>
      </div>
    </div>

    <div class="grid-2">
      <section class="card stack-sm">
        <div class="row-between">
          <h3 class="section-title" style="font-size:0.96rem">${escapeHtml(t('weeklyChartTitle'))}</h3>
          <div class="row-wrap" style="font-size:0.75rem;color:var(--text-muted)">
            <span><span class="donut-dot" style="display:inline-block;background:var(--border)"></span> ${escapeHtml(t('legendPlanned'))}</span>
            <span><span class="donut-dot" style="display:inline-block;background:var(--primary)"></span> ${escapeHtml(t('legendActual'))}</span>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="weekly-study-canvas" aria-label="${escapeHtml(t('weeklyChartTitle'))}"></canvas>
        </div>
      </section>

      <section class="card stack-sm">
        <h3 class="section-title" style="font-size:0.96rem">${escapeHtml(t('courseDistTitle'))}</h3>
        ${renderCourseDistributionHtml({ courses, focusLogs, lang, emptyLabel: t('noFocusHistory') })}
      </section>
    </div>

    <div class="grid-2" style="margin-top:14px">
      <section class="card stack-sm">
        <h3 class="section-title" style="font-size:0.96rem">${escapeHtml(t('heatmapTitle'))}</h3>
        ${renderHeatmapHtml({ focusLogs, studySessions, lang, todayStr })}
      </section>

      <section class="card stack-sm">
        <h3 class="section-title" style="font-size:0.96rem">${escapeHtml(t('flashcardMasteryTitle'))}</h3>
        ${
          fcStats.total === 0
            ? `<div class="chart-empty">${escapeHtml(t('noCardsYet'))}</div>`
            : `<div class="stack-sm">
                <div>
                  <div class="row-between" style="font-size:0.84rem;margin-bottom:4px"><span>${escapeHtml(t('masteryMastered'))}</span><strong>${fcStats.mastered}</strong></div>
                  <div class="progress-track"><div class="progress-fill success" style="width:${Math.round((fcStats.mastered / fcStats.total) * 100)}%"></div></div>
                </div>
                <div>
                  <div class="row-between" style="font-size:0.84rem;margin-bottom:4px"><span>${escapeHtml(t('masteryLearning'))}</span><strong>${fcStats.learning}</strong></div>
                  <div class="progress-track"><div class="progress-fill warning" style="width:${Math.round((fcStats.learning / fcStats.total) * 100)}%"></div></div>
                </div>
                <div>
                  <div class="row-between" style="font-size:0.84rem;margin-bottom:4px"><span>${escapeHtml(t('masteryNew'))}</span><strong>${fcStats.new}</strong></div>
                  <div class="progress-track"><div class="progress-fill" style="width:${Math.round((fcStats.new / fcStats.total) * 100)}%"></div></div>
                </div>
              </div>`
        }
      </section>
    </div>
  `;

  if (activeChartResizeObserver) {
    activeChartResizeObserver.disconnect();
    activeChartResizeObserver = null;
  }

  requestAnimationFrame(() => {
    const canvas = container.querySelector('#weekly-study-canvas');
    if (!canvas) return;
    const draw = () => drawWeeklyStudyChart(canvas, { focusLogs, studySessions, lang, todayStr });
    draw();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      const debouncedDraw = debounce(draw, 120);
      activeChartResizeObserver = new ResizeObserver(() => {
        if (!document.body.contains(canvas)) {
          activeChartResizeObserver?.disconnect();
          activeChartResizeObserver = null;
          return;
        }
        debouncedDraw();
      });
      activeChartResizeObserver.observe(canvas.parentElement);
    }
  });
}

function renderGpaTab(container, app) {
  const { courses, tasks, settingsMap, ui } = app.state;
  const lang = getLang();
  const savedScale = normalizeScale(settingsMap.gradingScale || getDefaultGradingScale());
  const scale = Array.isArray(ui.scaleDraft) ? ui.scaleDraft : savedScale;
  const hasScaleDraft = Array.isArray(ui.scaleDraft);
  const priorGpa = settingsMap.priorGpa || { gpa: 0, credits: 0 };
  const overrides = ui.gpaOverrides || {};

  const result = calculateGpa({ courses, tasks, scale, priorGpa, overrides });
  const hasOverrides = Object.keys(overrides).length > 0;

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('gpaTitle'))}</h2>
    </div>

    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('semesterGpa'))}</span>
        <span class="stat-value" style="color:var(--primary)">${result.semesterGpa.toFixed(2)}</span>
        <span class="stat-sub">/ ${result.maxPoints.toFixed(1)}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('cumulativeGpa'))}</span>
        <span class="stat-value" style="color:var(--accent)">${result.cumulativeGpa.toFixed(2)}</span>
        <span class="stat-sub">/ ${result.maxPoints.toFixed(1)}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('semesterCredits'))}</span>
        <span class="stat-value">${result.semesterCredits}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('totalCredits'))}</span>
        <span class="stat-value">${result.totalCredits}</span>
      </div>
    </div>

    <div class="grid-2" style="align-items:start">
      <section class="card stack-md">
        <div class="row-between" style="flex-wrap:wrap">
          <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('navCourses'))}</h3>
          <div class="row-wrap">
            ${hasOverrides ? `<button class="btn btn-sm btn-secondary" data-action="reset-whatif">${escapeHtml(t('resetWhatIf'))}</button>` : ''}
            <button class="btn btn-sm btn-primary" data-action="save-grades">${icon('check', 15)} ${escapeHtml(t('saveGradesBtn'))}</button>
          </div>
        </div>
        <p style="margin:0;font-size:0.82rem;color:var(--text-muted)">${escapeHtml(t('whatIfHint'))}</p>

        <div class="form-row-2">
          <div class="field">
            <label for="prior-gpa">${escapeHtml(t('priorGpaLabel'))}</label>
            <input id="prior-gpa" type="number" class="input" min="0" max="${result.maxPoints}" step="0.01" value="${priorGpa.gpa || 0}">
          </div>
          <div class="field">
            <label for="prior-cr">${escapeHtml(t('priorCreditsLabel'))}</label>
            <input id="prior-cr" type="number" class="input" min="0" max="300" step="1" value="${priorGpa.credits || 0}">
          </div>
        </div>

        ${
          courses.length === 0
            ? `<p style="color:var(--text-muted);font-size:0.88rem">${escapeHtml(t('noCoursesYet'))}</p>`
            : `<div class="table-scroll">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>${escapeHtml(t('navCourses'))}</th>
                      <th>${escapeHtml(t('creditsCol'))}</th>
                      <th>${escapeHtml(t('letterCol'))}</th>
                      <th>${escapeHtml(t('pointsCol'))}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${result.breakdown
                      .map((row) => {
                        const c = courses.find((x) => x.id === row.courseId);
                        const activeVal = overrides[row.courseId] !== undefined ? overrides[row.courseId] : (c?.currentGrade || '');
                        return `
                          <tr>
                            <td><strong>${escapeHtml(row.code)}</strong><br><span style="font-size:0.78rem;color:var(--text-muted)">${escapeHtml(row.name)}</span></td>
                            <td>${row.credits}</td>
                            <td>
                              <select class="select" style="min-height:36px;padding:4px 8px;min-width:86px" data-grade-course="${escapeHtml(row.courseId)}" aria-label="${escapeHtml(row.code)}">
                                <option value="">—</option>
                                ${scale.map((s) => `<option value="${escapeHtml(s.letter)}" ${activeVal.toUpperCase() === s.letter ? 'selected' : ''}>${escapeHtml(s.letter)} (${s.points})</option>`).join('')}
                              </select>
                              ${row.source === 'tasks' && row.letter ? `<div style="font-size:0.72rem;color:var(--accent);margin-top:3px">${escapeHtml(row.letter)} · ${escapeHtml(t('autoFromTasks', { pct: row.percent }))}</div>` : ''}
                            </td>
                            <td><strong>${row.points !== null ? row.points.toFixed(2) : '—'}</strong></td>
                          </tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </section>

      <section class="card stack-md">
        <div class="row-between" style="flex-wrap:wrap">
          <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('gradingScaleTitle'))}</h3>
          <select class="select" style="width:auto;min-height:36px;padding:4px 10px;font-size:0.82rem" id="scale-preset-select" aria-label="${escapeHtml(t('presetLabel'))}">
            <option value="">${escapeHtml(t('presetLabel'))}…</option>
            ${Object.values(GRADING_SCALE_PRESETS)
              .map((p) => `<option value="${p.id}">${escapeHtml(lang === 'ar' ? p.nameAr : p.nameEn)}</option>`)
              .join('')}
          </select>
        </div>
        ${hasScaleDraft ? `<div class="banner banner-info">${icon('alert', 15)} <span>${escapeHtml(t('unsavedScaleBanner'))}</span></div>` : ''}

        <div class="table-scroll">
          <table class="data-table" id="scale-editor-table">
            <thead>
              <tr>
                <th>${escapeHtml(t('letterCol'))}</th>
                <th>${escapeHtml(t('minPctCol'))}</th>
                <th>${escapeHtml(t('pointsCol'))}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${scale
                .map(
                  (row, i) => `
                <tr data-scale-row="${i}">
                  <td><input class="input" style="min-height:34px;padding:4px 8px;width:64px" data-col="letter" value="${escapeHtml(row.letter)}"></td>
                  <td><input type="number" class="input" style="min-height:34px;padding:4px 8px;width:74px" data-col="minPercent" min="0" max="100" value="${row.minPercent}"></td>
                  <td><input type="number" class="input" style="min-height:34px;padding:4px 8px;width:74px" data-col="points" min="0" max="10" step="0.05" value="${row.points}"></td>
                  <td><button type="button" class="icon-btn icon-btn-sm" data-remove-scale-row aria-label="${escapeHtml(t('delete'))}">${icon('x', 14)}</button></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="row-between">
          <button type="button" class="btn btn-sm btn-secondary" data-action="add-scale-row">${icon('plus', 14)} ${escapeHtml(t('addGradeRow'))}</button>
          <button type="button" class="btn btn-sm btn-primary" data-action="save-scale">${icon('check', 15)} ${escapeHtml(t('save'))}</button>
        </div>
      </section>
    </div>
  `;

  // Bind What-If grade changes
  container.querySelectorAll('[data-grade-course]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      app.state.ui.gpaOverrides = { ...(app.state.ui.gpaOverrides || {}), [sel.dataset.gradeCourse]: e.target.value };
      app.actions.render();
    });
  });

  container.querySelector('[data-action="reset-whatif"]')?.addEventListener('click', () => {
    app.state.ui.gpaOverrides = {};
    app.actions.render();
  });

  container.querySelector('[data-action="save-grades"]')?.addEventListener('click', async () => {
    const ov = app.state.ui.gpaOverrides || {};
    const nowIso = new Date().toISOString();
    const updatedCourses = [];
    for (const [cid, grade] of Object.entries(ov)) {
      const c = courses.find((x) => x.id === cid);
      if (c) updatedCourses.push({ ...c, currentGrade: grade, updatedAt: nowIso });
    }
    if (updatedCourses.length > 0) {
      await app.actions.saveMany('courses', updatedCourses, { silentRender: true });
    }
    app.state.ui.gpaOverrides = {};
    app.actions.toast(t('gradesSavedToast'));
    app.actions.render();
  });

  const savePrior = async () => {
    const gpa = Number(container.querySelector('#prior-gpa')?.value) || 0;
    const credits = Number(container.querySelector('#prior-cr')?.value) || 0;
    await app.actions.setSetting('priorGpa', { gpa, credits });
    app.actions.render();
  };
  container.querySelector('#prior-gpa')?.addEventListener('change', savePrior);
  container.querySelector('#prior-cr')?.addEventListener('change', savePrior);

  const readScaleRowsFromDom = () =>
    [...container.querySelectorAll('#scale-editor-table tbody tr')].map((tr) => ({
      letter: tr.querySelector('[data-col="letter"]').value.trim(),
      minPercent: Number(tr.querySelector('[data-col="minPercent"]').value),
      points: Number(tr.querySelector('[data-col="points"]').value),
    }));

  const syncScaleDraft = () => {
    app.state.ui.scaleDraft = readScaleRowsFromDom();
  };

  // Scale presets & editing
  container.querySelector('#scale-preset-select')?.addEventListener('change', async (e) => {
    const preset = GRADING_SCALE_PRESETS[e.target.value];
    if (!preset) return;
    app.state.ui.scaleDraft = null;
    await app.actions.setSetting('gradingScale', preset.rows.map((r) => ({ ...r })));
    app.actions.toast(t('scaleSavedToast'));
    app.actions.render();
  });

  const bindRowHandlers = () => {
    container.querySelectorAll('#scale-editor-table tbody input').forEach((inp) => {
      inp.oninput = syncScaleDraft;
    });
    container.querySelectorAll('[data-remove-scale-row]').forEach((b) => {
      b.onclick = () => {
        b.closest('tr')?.remove();
        syncScaleDraft();
      };
    });
  };
  bindRowHandlers();

  container.querySelector('[data-action="add-scale-row"]')?.addEventListener('click', () => {
    const tbody = container.querySelector('#scale-editor-table tbody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input class="input" style="min-height:34px;padding:4px 8px;width:64px" data-col="letter" value="B"></td>
      <td><input type="number" class="input" style="min-height:34px;padding:4px 8px;width:74px" data-col="minPercent" min="0" max="100" value="80"></td>
      <td><input type="number" class="input" style="min-height:34px;padding:4px 8px;width:74px" data-col="points" min="0" max="10" step="0.05" value="3.0"></td>
      <td><button type="button" class="icon-btn icon-btn-sm" data-remove-scale-row>${icon('x', 14)}</button></td>
    `;
    tbody.appendChild(tr);
    bindRowHandlers();
    syncScaleDraft();
  });

  container.querySelector('[data-action="save-scale"]')?.addEventListener('click', async () => {
    const norm = normalizeScale(readScaleRowsFromDom());
    app.state.ui.scaleDraft = null;
    await app.actions.setSetting('gradingScale', norm);
    app.actions.toast(t('scaleSavedToast'));
    app.actions.render();
  });
}

function openAttendanceModal(app) {
  const { courses } = app.state;
  const todayStr = toDateStr();
  const bodyHtml = `
    <form id="att-custom-form" class="form-grid">
      <div class="field">
        <label for="att-c">${escapeHtml(t('navCourses'))} *</label>
        <select id="att-c" name="courseId" class="select" required>
          ${courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="att-d">${escapeHtml(t('sessionDate'))} *</label>
          <input id="att-d" name="date" type="date" class="input" required value="${escapeHtml(todayStr)}">
        </div>
        <div class="field">
          <label for="att-s">${escapeHtml(t('logAttendance'))}</label>
          <select id="att-s" name="status" class="select">
            <option value="present">${escapeHtml(t('statusPresent'))}</option>
            <option value="absent">${escapeHtml(t('statusAbsent'))}</option>
            <option value="late">${escapeHtml(t('statusLate'))}</option>
            <option value="excused">${escapeHtml(t('statusExcused'))}</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="att-n">${escapeHtml(t('attendanceNoteLabel'))}</label>
        <input id="att-n" name="note" class="input" dir="auto" maxlength="120">
      </div>
    </form>
  `;
  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="att-custom-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;
  app.actions.openModal({
    title: t('logPastDateBtn'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      modalEl.querySelector('#att-custom-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const courseId = String(fd.get('courseId') || '');
        if (!courseId) return;
        await app.actions.saveItem('attendance', {
          id: generateId('att'),
          courseId,
          date: String(fd.get('date') || todayStr),
          timetableId: '',
          status: String(fd.get('status') || 'present'),
          note: String(fd.get('note') || '').trim(),
        });
        app.actions.toast(t('markedAttendance'));
        app.actions.closeModal({ force: true });
      });
    },
  });
}

function renderAttendanceTab(container, app) {
  const { courses, attendance } = app.state;
  const summary = computeOverallAttendance(courses, attendance);
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const recent = [...attendance].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 20);

  const statusLabels = {
    present: t('statusPresent'),
    absent: t('statusAbsent'),
    late: t('statusLate'),
    excused: t('statusExcused'),
  };
  const statusBadge = {
    present: 'badge-success',
    absent: 'badge-danger',
    late: 'badge-warning',
    excused: 'badge-neutral',
  };

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('attendanceTitle'))}</h2>
      ${courses.length > 0 ? `<button class="btn btn-primary" data-action="log-custom-att">${icon('plus', 16)} ${escapeHtml(t('logPastDateBtn'))}</button>` : ''}
    </div>

    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('overallAttendance'))}</span>
        <span class="stat-value">${summary.overallPercent}%</span>
        <span class="stat-sub">${summary.totalAttended} / ${summary.totalCounted}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('atRiskCourses'))}</span>
        <span class="stat-value" style="color:${summary.atRiskCount > 0 ? 'var(--danger)' : 'var(--success)'}">${summary.atRiskCount}</span>
      </div>
    </div>

    ${
      courses.length === 0
        ? `<div class="empty-state">
            <div class="empty-icon">${icon('userCheck', 26)}</div>
            <h3>${escapeHtml(t('noCoursesYet'))}</h3>
          </div>`
        : `<div class="grid-2" style="margin-bottom:16px">
            ${summary.perCourse
              .map((stat) => {
                const c = courseMap.get(stat.courseId);
                const color = c?.color || '#4F46E5';
                const fillCls = stat.status === 'danger' ? 'danger' : stat.status === 'warning' ? 'warning' : 'success';
                const advice =
                  stat.countedTotal === 0
                    ? t('noAttendanceLogs')
                    : stat.status === 'danger'
                      ? t('needAttendMsg', { n: stat.needToAttend, target: stat.target })
                      : t('canMissMsg', { n: stat.canMiss, target: stat.target });

                return `
                  <article class="card course-card stack-sm" style="--course-color:${escapeHtml(color)}">
                    <div class="row-between">
                      <div>
                        <span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>
                        <h3 style="margin:5px 0 0;font-size:1rem">${escapeHtml(c.name)}</h3>
                      </div>
                      <strong style="font-size:1.2rem;color:${stat.status === 'danger' ? 'var(--danger)' : 'var(--text)'}">${stat.countedTotal > 0 ? `${stat.percent}%` : '—'}</strong>
                    </div>

                    <div class="progress-track">
                      <div class="progress-fill ${fillCls}" style="width:${stat.countedTotal > 0 ? stat.percent : 0}%"></div>
                    </div>

                    <div style="font-size:0.8rem;color:var(--text-muted)">
                      ${escapeHtml(t('statusPresent'))}: ${stat.present} · ${escapeHtml(t('statusLate'))}: ${stat.late} · ${escapeHtml(t('statusAbsent'))}: ${stat.absent} · ${escapeHtml(t('statusExcused'))}: ${stat.excused}
                    </div>
                    <div style="font-size:0.82rem;font-weight:600;color:${stat.status === 'danger' ? 'var(--danger)' : 'var(--text-secondary)'}">
                      ${escapeHtml(advice)}
                    </div>

                    <div class="row-wrap" style="margin-top:4px">
                      <button class="btn btn-sm btn-secondary" data-att-course="${escapeHtml(c.id)}" data-att-status="present">+ ${escapeHtml(t('statusPresent'))}</button>
                      <button class="btn btn-sm btn-danger" data-att-course="${escapeHtml(c.id)}" data-att-status="absent">+ ${escapeHtml(t('statusAbsent'))}</button>
                      <button class="btn btn-sm btn-ghost" data-att-course="${escapeHtml(c.id)}" data-att-status="late">+ ${escapeHtml(t('statusLate'))}</button>
                      <button class="btn btn-sm btn-ghost" data-att-course="${escapeHtml(c.id)}" data-att-status="excused">+ ${escapeHtml(t('statusExcused'))}</button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>`
    }

    <section class="card stack-sm">
      <h3 class="section-title" style="font-size:0.96rem">${escapeHtml(t('recentLogs'))}</h3>
      ${
        recent.length === 0
          ? `<p style="color:var(--text-muted);font-size:0.88rem;margin:0">${escapeHtml(t('noAttendanceLogs'))}</p>`
          : `<div class="stack-sm">
              ${recent
                .map((rec) => {
                  const c = courseMap.get(rec.courseId);
                  return `
                    <div class="session-row" style="--course-color:${escapeHtml(c?.color || '#4F46E5')}">
                      <div class="session-time">${escapeHtml(rec.date)}</div>
                      <div class="session-info">
                        <div class="session-title" dir="auto">${escapeHtml(c ? `${c.code} · ${c.name}` : t('general'))}</div>
                        ${rec.note ? `<div class="session-sub" dir="auto">${escapeHtml(rec.note)}</div>` : ''}
                      </div>
                      <span class="badge ${statusBadge[rec.status] || 'badge-neutral'}">${escapeHtml(statusLabels[rec.status] || rec.status)}</span>
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}" data-delete-att="${escapeHtml(rec.id)}">${icon('trash', 14)}</button>
                    </div>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;

  container.querySelector('[data-action="log-custom-att"]')?.addEventListener('click', () => openAttendanceModal(app));
  container.querySelectorAll('[data-att-course]').forEach((b) => {
    b.addEventListener('click', () => app.actions.quickLogAttendance(b.dataset.attCourse, b.dataset.attStatus));
  });
  container.querySelectorAll('[data-delete-att]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteItem('attendance', b.dataset.deleteAtt);
    });
  });
}

function renderSettingsTab(container, app) {
  const { settingsMap, storageStatus } = app.state;
  const theme = settingsMap.theme || 'system';
  const lang = getLang();
  const weekStart = settingsMap.weekStart ?? 6;
  const canInstall = app.actions.canInstallPwa();
  const standalone = app.actions.isStandalone();
  const lastBackup = settingsMap.lastBackupAt ? settingsMap.lastBackupAt.slice(0, 10) : null;
  const usageKb = Math.round((storageStatus?.usageBytes || 0) / 1024);

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('settingsTitle'))}</h2>
    </div>

    <div class="grid-2" style="align-items:start">
      <section class="card stack-md">
        <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('appearanceSection'))}</h3>

        <div class="field">
          <label for="set-theme">${escapeHtml(t('themeLabel'))}</label>
          <select id="set-theme" class="select">
            <option value="light" ${theme === 'light' ? 'selected' : ''}>${escapeHtml(t('themeLight'))}</option>
            <option value="dark" ${theme === 'dark' ? 'selected' : ''}>${escapeHtml(t('themeDark'))}</option>
            <option value="system" ${theme === 'system' ? 'selected' : ''}>${escapeHtml(t('themeSystem'))}</option>
          </select>
        </div>

        <div class="field">
          <label for="set-lang">${escapeHtml(t('languageLabel'))}</label>
          <select id="set-lang" class="select">
            <option value="en" ${lang === 'en' ? 'selected' : ''}>English (LTR)</option>
            <option value="ar" ${lang === 'ar' ? 'selected' : ''}>العربية (RTL)</option>
          </select>
        </div>

        <div class="field">
          <label for="set-weekstart">${escapeHtml(t('weekStartLabel'))}</label>
          <select id="set-weekstart" class="select">
            ${[6, 0, 1].map((d) => `<option value="${d}" ${Number(weekStart) === d ? 'selected' : ''}>${escapeHtml(getDayName(d))}</option>`).join('')}
          </select>
        </div>

        <hr class="md-hr">

        <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('pwaSection'))}</h3>
        <p style="margin:0;font-size:0.84rem;color:var(--text-muted)">
          ${escapeHtml(standalone ? t('pwaInstalled') : canInstall ? t('pwaReady') : t('pwaManualHint'))}
        </p>
        ${
          canInstall && !standalone
            ? `<button class="btn btn-primary" data-action="install-pwa">${icon('install', 16)} ${escapeHtml(t('installApp'))}</button>`
            : ''
        }
      </section>

      <section class="card stack-md">
        <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('backupSection'))}</h3>
        <p style="margin:0;font-size:0.84rem;color:var(--text-muted)">${escapeHtml(t('backupDesc'))}</p>

        <div class="banner ${storageStatus?.persisted ? 'banner-info' : 'banner-warning'}" style="flex-direction:column;gap:4px">
          <strong>${escapeHtml(t('storageStatusTitle'))}</strong>
          <span>${escapeHtml(storageStatus?.persisted ? t('storagePersistent') : t('storageBestEffort'))}${usageKb > 0 ? ` (${usageKb} KB)` : ''}</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">${escapeHtml(lastBackup ? t('lastBackupLabel', { date: lastBackup }) : t('noBackupYet'))}</span>
        </div>

        <button class="btn btn-primary" data-action="export-backup">${icon('download', 16)} ${escapeHtml(t('exportBackupBtn'))}</button>

        <div class="field">
          <label for="import-mode">${escapeHtml(t('importBackupBtn'))}</label>
          <select id="import-mode" class="select">
            <option value="merge">${escapeHtml(t('importModeMerge'))}</option>
            <option value="replace">${escapeHtml(t('importModeReplace'))}</option>
          </select>
        </div>

        <input type="file" id="import-file-input" accept="application/json,.json" hidden>
        <button class="btn btn-secondary" data-action="trigger-import">${icon('upload', 16)} ${escapeHtml(t('importBackupBtn'))}</button>

        <hr class="md-hr">

        <h3 class="section-title" style="font-size:0.98rem">${escapeHtml(t('sampleDataSection'))}</h3>
        <div class="row-wrap">
          <button class="btn btn-secondary" data-action="load-sample">${icon('sparkles', 16)} ${escapeHtml(t('loadSampleAgainBtn'))}</button>
          <button class="btn btn-danger" data-action="clear-all">${icon('trash', 16)} ${escapeHtml(t('clearAllDataBtn'))}</button>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#set-theme')?.addEventListener('change', (e) => app.actions.setTheme(e.target.value));
  container.querySelector('#set-lang')?.addEventListener('change', (e) => app.actions.setLanguage(e.target.value));
  container.querySelector('#set-weekstart')?.addEventListener('change', (e) => app.actions.setSetting('weekStart', Number(e.target.value)));
  container.querySelector('[data-action="install-pwa"]')?.addEventListener('click', () => app.actions.triggerInstallPrompt());
  container.querySelector('[data-action="export-backup"]')?.addEventListener('click', () => app.actions.exportBackupFile());

  const fileInput = container.querySelector('#import-file-input');
  container.querySelector('[data-action="trigger-import"]')?.addEventListener('click', () => fileInput.click());
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mode = container.querySelector('#import-mode')?.value || 'merge';
    try {
      if (file.size > 15 * 1024 * 1024) {
        app.actions.toast(t('backupTooLarge'), 'error');
        return;
      }
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupPayload(parsed);
      if (!check.valid) {
        app.actions.toast(t('backupInvalidToast', { error: check.error }), 'error');
        return;
      }

      const summaryRows = [
        `${t('navCourses')}: ${check.counts.courses}`,
        `${t('navTimetable')}: ${check.counts.timetable}`,
        `${t('navTasks')}: ${check.counts.tasks}`,
        `${t('navAutoPlan')}: ${check.counts.studySessions}`,
        `${t('navFlashcards')}: ${check.counts.flashcards}`,
        `${t('navNotes')}: ${check.counts.notes}`,
        `${t('navAttendance')}: ${check.counts.attendance}`,
        `${t('focusHistory')}: ${check.counts.focusLogs}`,
      ];

      app.actions.openModal({
        title: t('confirmImportTitle'),
        bodyHtml: `
          <div class="stack-md">
            <div class="banner ${mode === 'replace' ? 'banner-danger' : 'banner-info'}">
              ${icon('alert', 18)}
              <span>${escapeHtml(mode === 'replace' ? t('confirmImportReplaceWarn') : t('confirmImportMergeHint'))}</span>
            </div>
            ${check.exportedAt ? `<div style="font-size:0.84rem;color:var(--text-muted)">${escapeHtml(check.exportedAt.slice(0, 19).replace('T', ' '))}</div>` : ''}
            <div class="row-wrap">
              ${summaryRows.map((row) => `<span class="badge badge-neutral">${escapeHtml(row)}</span>`).join('')}
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
          <button type="button" class="btn ${mode === 'replace' ? 'btn-danger' : 'btn-primary'}" id="confirm-import-go">${icon('upload', 16)} ${escapeHtml(t('confirmImportBtn'))}</button>
        `,
        onMount(modalEl) {
          modalEl.querySelector('#confirm-import-go').addEventListener('click', async () => {
            app.actions.closeModal({ force: true });
            await app.actions.importBackupData(parsed, mode);
          });
        },
      });
    } catch (err) {
      app.actions.toast(t('backupInvalidToast', { error: err.message || 'JSON parse error' }), 'error');
    } finally {
      fileInput.value = '';
    }
  });

  container.querySelector('[data-action="load-sample"]')?.addEventListener('click', () => app.actions.loadSampleSemester());
  container.querySelector('[data-action="clear-all"]')?.addEventListener('click', async () => {
    if (!confirm(t('clearAllConfirm'))) return;
    await app.actions.clearAllData();
  });
}

export function renderInsightsView(container, app) {
  const activeTab = app.state.subtab || 'charts';

  container.innerHTML = `
    <div class="subtabs" role="tablist">
      <button class="subtab-btn ${activeTab === 'charts' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'charts'}" data-subtab="charts">
        ${icon('chart', 16)} ${escapeHtml(t('navCharts'))}
      </button>
      <button class="subtab-btn ${activeTab === 'gpa' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'gpa'}" data-subtab="gpa">
        ${icon('graduation', 16)} ${escapeHtml(t('navGpa'))}
      </button>
      <button class="subtab-btn ${activeTab === 'attendance' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'attendance'}" data-subtab="attendance">
        ${icon('userCheck', 16)} ${escapeHtml(t('navAttendance'))}
      </button>
      <button class="subtab-btn ${activeTab === 'settings' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'settings'}" data-subtab="settings">
        ${icon('settings', 16)} ${escapeHtml(t('navSettings'))}
      </button>
    </div>
    <div id="insights-tab-body"></div>
  `;

  container.querySelectorAll('[data-subtab]').forEach((b) => {
    b.addEventListener('click', () => app.actions.navigate('insights', b.dataset.subtab));
  });

  const body = container.querySelector('#insights-tab-body');
  if (activeTab === 'gpa') renderGpaTab(body, app);
  else if (activeTab === 'attendance') renderAttendanceTab(body, app);
  else if (activeTab === 'settings') renderSettingsTab(body, app);
  else renderChartsTab(body, app);
}
