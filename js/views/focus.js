/**
 * Focus Timer View:
 * - Pomodoro, Short Break, Long Break, Custom, Stopwatch modes
 * - SVG circular progress ring updated smoothly on tick without full re-render
 * - Link to Course / Task / Note
 * - Configurable durations & audio toggle
 * - Session History with daily/weekly/all-time stats
 */

import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { DEFAULT_POMODORO, formatClock } from '../timer.js';
import { addDays, escapeHtml, formatDurationCompact, hexToRgba, localDateFromIso, toDateStr } from '../utils.js';

const RING_RADIUS = 96;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

export function updateFocusTimerDisplay(snap) {
  const digitsEl = document.getElementById('timer-digits-live');
  const ringEl = document.getElementById('timer-ring-progress');
  const pillEl = document.getElementById('header-timer-pill');
  const pillText = document.getElementById('header-timer-text');

  const displaySeconds = snap.mode === 'stopwatch' ? snap.elapsedSeconds : snap.remainingSeconds;
  const formatted = formatClock(displaySeconds);

  if (digitsEl) digitsEl.textContent = formatted;
  if (ringEl) {
    let frac = 0;
    if (snap.mode === 'stopwatch') {
      frac = ((snap.elapsedSeconds % 3600) / 3600);
    } else if (snap.plannedSeconds > 0) {
      frac = Math.min(1, Math.max(0, 1 - snap.remainingSeconds / snap.plannedSeconds));
    }
    ringEl.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - frac)));
  }

  if (pillEl && pillText) {
    if (snap.status === 'running' || snap.status === 'paused') {
      pillEl.hidden = false;
      pillText.textContent = formatted;
    } else {
      pillEl.hidden = true;
    }
  }
}

export function renderFocusView(container, app) {
  const { courses, tasks, focusLogs, settingsMap } = app.state;
  const lang = getLang();
  const timer = app.actions.timer;
  const snap = timer.getSnapshot();
  const cfg = { ...DEFAULT_POMODORO, ...(settingsMap.pomodoroConfig || {}) };
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const todayStr = toDateStr();
  const weekStartStr = addDays(todayStr, -6);

  const studyLogs = focusLogs.filter((l) => l.mode !== 'short_break' && l.mode !== 'long_break');
  const todayMin = studyLogs
    .filter((l) => localDateFromIso(l.startedAt) === todayStr)
    .reduce((s, l) => s + (Number(l.actualMinutes) || 0), 0);
  const weekMin = studyLogs
    .filter((l) => localDateFromIso(l.startedAt) >= weekStartStr)
    .reduce((s, l) => s + (Number(l.actualMinutes) || 0), 0);
  const allMin = studyLogs.reduce((s, l) => s + (Number(l.actualMinutes) || 0), 0);

  const modeLabels = {
    pomodoro: t('modePomodoro'),
    short_break: t('modeShortBreak'),
    long_break: t('modeLongBreak'),
    custom: t('modeCustom'),
    stopwatch: t('modeStopwatch'),
  };

  const displaySeconds = snap.mode === 'stopwatch' ? snap.elapsedSeconds : snap.remainingSeconds;
  const initFrac =
    snap.mode === 'stopwatch'
      ? (snap.elapsedSeconds % 3600) / 3600
      : snap.plannedSeconds > 0
        ? Math.min(1, Math.max(0, 1 - snap.remainingSeconds / snap.plannedSeconds))
        : 0;

  const sortedHistory = [...focusLogs].sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || '')).slice(0, 30);

  container.innerHTML = `
    <div class="stats-grid" style="margin-bottom:16px">
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('totalFocusToday'))}</span>
        <span class="stat-value">${escapeHtml(formatDurationCompact(todayMin, lang))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('totalFocusWeek'))}</span>
        <span class="stat-value">${escapeHtml(formatDurationCompact(weekMin, lang))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('totalFocusAll'))}</span>
        <span class="stat-value">${escapeHtml(formatDurationCompact(allMin, lang))}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${escapeHtml(t('modePomodoro'))}</span>
        <span class="stat-value">${snap.completedCycles || 0}</span>
      </div>
    </div>

    <div class="grid-2" style="align-items:start">
      <section class="card timer-card">
        <div class="filter-bar" style="justify-content:center;margin-bottom:6px">
          ${['pomodoro', 'short_break', 'long_break', 'custom', 'stopwatch']
            .map(
              (m) =>
                `<button class="chip-btn ${snap.mode === m ? 'active' : ''}" data-timer-mode="${m}">${escapeHtml(modeLabels[m])}</button>`
            )
            .join('')}
        </div>

        ${
          snap.mode === 'custom'
            ? `<div class="stack-sm" style="align-items:center;margin-top:6px">
                <div class="row-wrap" style="justify-content:center;gap:6px">
                  <label for="custom-mins" style="font-size:0.84rem;color:var(--text-muted)">${escapeHtml(t('customMinutes'))}:</label>
                  <input id="custom-mins" type="number" class="input" style="width:86px;min-height:38px" min="1" max="240" value="${Math.max(1, Math.round(snap.plannedSeconds / 60))}">
                </div>
                <div class="row-wrap" style="justify-content:center;gap:5px">
                  ${[25, 45, 50, 60].map((m) => `<button type="button" class="chip-btn ${Math.round(snap.plannedSeconds / 60) === m ? 'active' : ''}" data-custom-preset="${m}">${escapeHtml(t('minutesShort', { n: m }))}</button>`).join('')}
                </div>
              </div>`
            : ''
        }

        <div class="timer-ring-wrap">
          <svg class="timer-ring-svg" viewBox="0 0 220 220" aria-hidden="true">
            <circle cx="110" cy="110" r="${RING_RADIUS}" fill="none" stroke="var(--surface-alt)" stroke-width="12"/>
            <circle id="timer-ring-progress" cx="110" cy="110" r="${RING_RADIUS}" fill="none" stroke="var(--primary)" stroke-width="12" stroke-linecap="round"
              stroke-dasharray="${RING_CIRC.toFixed(2)}" stroke-dashoffset="${(RING_CIRC * (1 - initFrac)).toFixed(2)}"/>
          </svg>
          <div class="timer-ring-center">
            <div id="timer-digits-live" class="timer-digits">${formatClock(displaySeconds)}</div>
            <div class="timer-mode-label">${escapeHtml(modeLabels[snap.mode])}</div>
          </div>
        </div>

        <div class="row-wrap" style="justify-content:center;gap:10px">
          ${
            snap.status === 'running'
              ? `<button class="btn btn-lg btn-secondary" data-timer-action="pause">${icon('pause', 18)} ${escapeHtml(t('pause'))}</button>`
              : `<button class="btn btn-lg btn-primary" data-timer-action="start">${icon('play', 18)} ${escapeHtml(snap.status === 'paused' ? t('resume') : t('start'))}</button>`
          }
          <button class="btn btn-lg btn-secondary" data-timer-action="reset">${icon('refresh', 17)} ${escapeHtml(t('reset'))}</button>
          ${
            snap.status !== 'idle' || snap.elapsedSeconds >= 30
              ? `<button class="btn btn-lg btn-success" data-timer-action="finish">${icon('check', 18)} ${escapeHtml(t('finishSave'))}</button>`
              : ''
          }
        </div>
      </section>

      <section class="card stack-md">
        <div class="form-grid">
          <div class="field">
            <label for="f-course">${escapeHtml(t('linkCourse'))}</label>
            <select id="f-course" class="select">
              <option value="">${escapeHtml(t('general'))}</option>
              ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${snap.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="f-task">${escapeHtml(t('linkTask'))}</label>
            <select id="f-task" class="select">
              <option value="">${escapeHtml(t('none'))}</option>
              ${tasks
                .filter((tk) => tk.status !== 'done')
                .map((tk) => `<option value="${escapeHtml(tk.id)}" ${snap.taskId === tk.id ? 'selected' : ''}>${escapeHtml(tk.title)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="field">
            <label for="f-note">${escapeHtml(t('sessionNote'))}</label>
            <input id="f-note" class="input" dir="auto" maxlength="120" value="${escapeHtml(snap.note || '')}" placeholder="${escapeHtml(t('placeholderFocusNote'))}">
          </div>
        </div>

        <hr class="md-hr">

        <div class="stack-sm">
          <div class="row-between">
            <strong style="font-size:0.9rem">${escapeHtml(t('timerSettings'))}</strong>
            <button class="btn btn-sm btn-ghost" data-toggle-sound>
              ${icon(cfg.soundEnabled !== false ? 'volume' : 'volumeOff', 16)} ${escapeHtml(t('soundChime'))}
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
            <div class="field">
              <label for="cfg-pomo">${escapeHtml(t('modePomodoro'))}</label>
              <input id="cfg-pomo" type="number" class="input" min="5" max="120" value="${cfg.focusMinutes}">
            </div>
            <div class="field">
              <label for="cfg-sb">${escapeHtml(t('modeShortBreak'))}</label>
              <input id="cfg-sb" type="number" class="input" min="1" max="30" value="${cfg.shortBreak}">
            </div>
            <div class="field">
              <label for="cfg-lb">${escapeHtml(t('modeLongBreak'))}</label>
              <input id="cfg-lb" type="number" class="input" min="5" max="60" value="${cfg.longBreak}">
            </div>
          </div>
        </div>
      </section>
    </div>

    <section class="card stack-sm" style="margin-top:16px">
      <h3 class="section-title">${icon('clock', 17)} ${escapeHtml(t('focusHistory'))}</h3>
      ${
        sortedHistory.length === 0
          ? `<p style="color:var(--text-muted);font-size:0.88rem;margin:4px 0">${escapeHtml(t('noFocusHistory'))}</p>`
          : `<div class="stack-sm">
              ${sortedHistory
                .map((log) => {
                  const c = courseMap.get(log.courseId);
                  const color = c?.color || '#4F46E5';
                  const dStr = localDateFromIso(log.startedAt);
                  return `
                    <div class="session-row" style="--course-color:${escapeHtml(color)}">
                      <div class="session-time">${escapeHtml(dStr)}</div>
                      <div class="session-info">
                        <div class="session-title">${escapeHtml(log.note || (c ? c.name : modeLabels[log.mode] || t('focusTitle')))}</div>
                        <div class="session-sub">
                          ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>` : ''}
                          <span class="badge badge-primary">${escapeHtml(formatDurationCompact(log.actualMinutes, lang))}</span>
                          <span class="badge badge-neutral">${escapeHtml(modeLabels[log.mode] || log.mode)}</span>
                        </div>
                      </div>
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}" data-delete-log="${escapeHtml(log.id)}">${icon('trash', 14)}</button>
                    </div>`;
                })
                .join('')}
            </div>`
      }
    </section>
  `;

  // Bind mode buttons (guard discarding active timer progress >= 30s)
  const confirmTimerDiscard = () => {
    const cur = timer.getSnapshot();
    if (cur.status !== 'idle' && cur.elapsedSeconds >= 30) {
      return confirm(t('timerDiscardConfirm'));
    }
    return true;
  };

  container.querySelectorAll('[data-timer-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      if (b.dataset.timerMode === timer.getSnapshot().mode) return;
      if (!confirmTimerDiscard()) return;
      timer.setMode(b.dataset.timerMode);
      app.actions.render();
    });
  });

  container.querySelector('#custom-mins')?.addEventListener('change', (e) => {
    if (!confirmTimerDiscard()) return;
    timer.setMode('custom', Number(e.target.value) || 45);
    app.actions.render();
  });

  container.querySelectorAll('[data-custom-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      if (!confirmTimerDiscard()) return;
      timer.setMode('custom', Number(b.dataset.customPreset) || 45);
      app.actions.render();
    });
  });

  container.querySelectorAll('[data-timer-action]').forEach((b) => {
    b.addEventListener('click', () => {
      const act = b.dataset.timerAction;
      if (act === 'start') timer.start();
      else if (act === 'pause') timer.pause();
      else if (act === 'reset') {
        if (!confirmTimerDiscard()) return;
        timer.reset();
      } else if (act === 'finish') timer.finish(true);
      app.actions.render();
    });
  });

  container.querySelector('#f-course')?.addEventListener('change', (e) => timer.setContext({ courseId: e.target.value }));
  container.querySelector('#f-task')?.addEventListener('change', (e) => {
    const tk = tasks.find((x) => x.id === e.target.value);
    timer.setContext({ taskId: e.target.value, courseId: tk?.courseId || snap.courseId });
  });
  container.querySelector('#f-note')?.addEventListener('input', (e) => timer.setContext({ note: e.target.value }));

  const saveCfg = async () => {
    const nextCfg = {
      ...cfg,
      focusMinutes: Math.max(5, Math.min(120, Number(container.querySelector('#cfg-pomo')?.value) || 25)),
      shortBreak: Math.max(1, Math.min(30, Number(container.querySelector('#cfg-sb')?.value) || 5)),
      longBreak: Math.max(5, Math.min(60, Number(container.querySelector('#cfg-lb')?.value) || 15)),
    };
    await app.actions.setSetting('pomodoroConfig', nextCfg);
    if (timer.getSnapshot().status === 'idle') {
      timer.setMode(timer.getSnapshot().mode);
    }
  };
  ['#cfg-pomo', '#cfg-sb', '#cfg-lb'].forEach((sel) => container.querySelector(sel)?.addEventListener('change', saveCfg));

  container.querySelector('[data-toggle-sound]')?.addEventListener('click', async () => {
    await app.actions.setSetting('pomodoroConfig', { ...cfg, soundEnabled: cfg.soundEnabled === false });
    app.actions.render();
  });

  container.querySelectorAll('[data-delete-log]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteItem('focusLogs', b.dataset.deleteLog);
    });
  });
}
