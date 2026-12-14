/**
 * StudyPulse App Bootstrap, State Store, Router, Modal/Toast Manager,
 * Atomic Data Operations, Storage Persistence, Cross-Tab Sync & PWA SW Registration.
 */

import * as db from './db.js';
import { getLang, setLang, t } from './i18n.js';
import { icon } from './icons.js';
import { DEFAULT_AVAILABILITY, generateStudyPlan } from './planner.js';
import { DEFAULT_POMODORO, FocusTimerEngine } from './timer.js';
import { isCardDue } from './sm2.js';
import { buildSampleSemester } from './sample-data.js';
import { escapeHtml, generateId, nowTimeStr, roundTo, toDateStr } from './utils.js';

import { renderDashboardView } from './views/dashboard.js';
import { openCourseModal } from './views/courses.js';
import { openTaskModal, renderScheduleView } from './views/schedule.js';
import { renderFocusView, updateFocusTimerDisplay } from './views/focus.js';
import { renderToolsView } from './views/tools.js';
import { renderInsightsView } from './views/insights.js';
import { openSearchModal } from './views/search.js';

let deferredInstallPrompt = null;
let lastFocusedElement = null;
let modalIsDirty = false;
let backdropPointerDownOnSelf = false;
let activeModalTrapHandler = null;
const inFlightSessions = new Set();

const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('studypulse-sync') : null;
function broadcastSync() {
  try {
    syncChannel?.postMessage({ type: 'db-updated', at: Date.now() });
  } catch (_) {
    // Ignore
  }
}

const state = {
  courses: [],
  timetable: [],
  tasks: [],
  studySessions: [],
  focusLogs: [],
  flashcards: [],
  notes: [],
  attendance: [],
  settingsMap: {},
  storageStatus: { persisted: false, usageBytes: 0, quotaBytes: 0, supported: false },
  route: 'dashboard',
  subtab: null,
  ui: {
    selectedTimetableDay: new Date().getDay(),
    taskFilterStatus: 'pending',
    taskFilterCourse: '',
    fcFilterCourse: '',
    noteFilterCourse: '',
    noteQuery: '',
    gpaOverrides: {},
    scaleDraft: null,
    reviewSession: null,
    lastPlanWarnings: [],
    planOutdated: false,
  },
};

function applyTheme(themePref = 'system') {
  let effective = themePref;
  if (themePref === 'system') {
    effective = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', effective === 'dark' ? 'dark' : 'light');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effective === 'dark' ? '#0B1120' : '#4F46E5');
  }
}

function getEffectiveTheme() {
  return document.documentElement.getAttribute('data-theme') || 'light';
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

function closeModal({ force = false } = {}) {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop || backdrop.hidden) return;
  if (!force && modalIsDirty) {
    if (!confirm(t('unsavedChangesConfirm'))) return;
  }
  modalIsDirty = false;
  if (activeModalTrapHandler) {
    document.removeEventListener('keydown', activeModalTrapHandler);
    activeModalTrapHandler = null;
  }
  backdrop.hidden = true;
  backdrop.innerHTML = '';
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

function openModal({ title, bodyHtml, footerHtml = '', onMount }) {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop) return;
  lastFocusedElement = document.activeElement;
  modalIsDirty = false;

  backdrop.innerHTML = `
    <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="modal-title-heading">
      <div class="modal-header">
        <h2 id="modal-title-heading" class="modal-title">${escapeHtml(title)}</h2>
        <button type="button" class="icon-btn icon-btn-sm" data-modal-close aria-label="${escapeHtml(t('close'))}">${icon('x', 18)}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;
  backdrop.hidden = false;

  const panel = backdrop.querySelector('.modal-panel');
  const form = panel.querySelector('form');
  if (form) {
    form.addEventListener('input', () => { modalIsDirty = true; });
    form.addEventListener('change', () => { modalIsDirty = true; });
    form.addEventListener('submit', () => { modalIsDirty = false; });
  }

  backdrop.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', () => closeModal()));

  backdrop.onpointerdown = (e) => {
    backdropPointerDownOnSelf = e.target === backdrop;
  };
  backdrop.onclick = (e) => {
    if (e.target === backdrop && backdropPointerDownOnSelf) closeModal();
    backdropPointerDownOnSelf = false;
  };

  // Focus trap inside modal panel (WCAG 2.1 AA dialog pattern)
  if (activeModalTrapHandler) document.removeEventListener('keydown', activeModalTrapHandler);
  activeModalTrapHandler = (e) => {
    if (e.key !== 'Tab' || backdrop.hidden) return;
    const focusables = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', activeModalTrapHandler);

  if (onMount) onMount(panel);

  // Move initial focus inside modal (first input/select/textarea or close button)
  requestAnimationFrame(() => {
    if (backdrop.hidden || panel.contains(document.activeElement)) return;
    const firstField = panel.querySelector('input:not([type="hidden"]), select, textarea, button');
    if (firstField) firstField.focus();
  });
}

async function refreshStateFromDB() {
  const all = await db.loadAllData();
  state.courses = all.courses || [];
  state.timetable = all.timetable || [];
  state.tasks = all.tasks || [];
  state.studySessions = all.studySessions || [];
  state.focusLogs = all.focusLogs || [];
  state.flashcards = all.flashcards || [];
  state.notes = all.notes || [];
  state.attendance = all.attendance || [];
  state.settingsMap = all.settingsMap || {};
  if (Array.isArray(state.settingsMap.lastPlanWarnings)) {
    state.ui.lastPlanWarnings = state.settingsMap.lastPlanWarnings;
  }
}

function hasAnyUserData() {
  return (
    state.courses.length +
      state.tasks.length +
      state.notes.length +
      state.flashcards.length +
      state.focusLogs.length +
      state.attendance.length >
    0
  );
}

function resetTransientState() {
  timer.reset({ clearContext: true });
  state.ui.gpaOverrides = {};
  state.ui.scaleDraft = null;
  state.ui.reviewSession = null;
  state.ui.taskFilterCourse = '';
  state.ui.fcFilterCourse = '';
  state.ui.noteFilterCourse = '';
  state.ui.noteQuery = '';
  state.ui.lastPlanWarnings = [];
  state.ui.planOutdated = false;
}

async function safeDbWrite(fn) {
  try {
    const res = await fn();
    broadcastSync();
    return res;
  } catch (err) {
    console.error('StudyPulse DB error:', err);
    showToast(t('dbWriteError'), 'error');
    throw err;
  }
}

const timer = new FocusTimerEngine({
  getConfig: () => ({ ...DEFAULT_POMODORO, ...(state.settingsMap.pomodoroConfig || {}) }),
  onTick: (snap) => updateFocusTimerDisplay(snap),
  onStorageError: () => showToast(t('dbWriteError'), 'error'),
  onShortDiscard: () => showToast(t('timerTooShortToast')),
  onComplete: async (payload) => {
    const log = { id: generateId('foc'), ...payload };
    let updatedSess = null;
    let updatedTk = null;

    if (payload.studySessionId) {
      const sess = state.studySessions.find((s) => s.id === payload.studySessionId);
      if (sess && sess.status !== 'completed') {
        updatedSess = { ...sess, status: 'completed', actualMinutes: payload.actualMinutes };
      }
    }

    if (payload.taskId && payload.mode !== 'short_break' && payload.mode !== 'long_break') {
      const tk = state.tasks.find((x) => x.id === payload.taskId);
      if (tk) {
        const nextHours = roundTo((Number(tk.completedHours) || 0) + payload.actualMinutes / 60, 2);
        updatedTk = {
          ...tk,
          completedHours: nextHours,
          status: tk.status === 'todo' ? 'in_progress' : tk.status,
        };
      }
    }

    await safeDbWrite(() =>
      db.completeStudySessionTransaction({ updatedSession: updatedSess, updatedTask: updatedTk, focusLog: log })
    );

    state.focusLogs.push(log);
    if (updatedSess) {
      const idx = state.studySessions.findIndex((s) => s.id === updatedSess.id);
      if (idx >= 0) state.studySessions[idx] = updatedSess;
    }
    if (updatedTk) {
      const idx = state.tasks.findIndex((x) => x.id === updatedTk.id);
      if (idx >= 0) state.tasks[idx] = updatedTk;
    }

    showToast(t('focusLoggedToast', { mins: payload.actualMinutes }));
    render();
  },
});

const actions = {
  timer,
  render,
  openModal,
  closeModal: (opts) => closeModal(opts || { force: true }),
  toast: showToast,
  openCourseModal: (existing) => openCourseModal(app, existing),
  openTaskModal: (existing) => openTaskModal(app, existing),

  navigate(route, subtab = null) {
    state.route = route;
    if (route === 'schedule') state.subtab = subtab || 'plan';
    else if (route === 'tools') state.subtab = subtab || 'flashcards';
    else if (route === 'insights') state.subtab = subtab || 'charts';
    else state.subtab = subtab;

    if (route !== 'tools' || state.subtab !== 'flashcards') {
      state.ui.reviewSession = null;
    }

    const hash = state.subtab ? `#${route}/${state.subtab}` : `#${route}`;
    if (window.location.hash !== hash) {
      history.replaceState(null, '', hash);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    render();
  },

  async saveItem(storeName, item, { silentRender = false } = {}) {
    await safeDbWrite(() => db.putItem(storeName, item));
    const list = state[storeName];
    if (Array.isArray(list)) {
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item;
      else list.push(item);
    }
    if (!silentRender) render();
  },

  async saveMany(storeName, items = [], { silentRender = false } = {}) {
    if (!items.length) return;
    await safeDbWrite(() => db.putMany(storeName, items));
    const list = state[storeName];
    if (Array.isArray(list)) {
      for (const item of items) {
        const idx = list.findIndex((x) => x.id === item.id);
        if (idx >= 0) list[idx] = item;
        else list.push(item);
      }
    }
    if (!silentRender) render();
  },

  async deleteItem(storeName, id) {
    await safeDbWrite(() => db.deleteItem(storeName, id));
    if (Array.isArray(state[storeName])) {
      state[storeName] = state[storeName].filter((x) => x.id !== id);
    }
    render();
  },

  async deleteCourseCascade(courseId) {
    await safeDbWrite(() => db.deleteCourseTransaction(courseId));
    await refreshStateFromDB();
    if (timer.state.courseId === courseId) timer.setContext({ courseId: '' });
    if (state.ui.gpaOverrides?.[courseId] !== undefined) delete state.ui.gpaOverrides[courseId];
    if (state.ui.taskFilterCourse === courseId) state.ui.taskFilterCourse = '';
    if (state.ui.fcFilterCourse === courseId) state.ui.fcFilterCourse = '';
    if (state.ui.noteFilterCourse === courseId) state.ui.noteFilterCourse = '';
    state.ui.planOutdated = true;
    render();
  },

  async setSetting(key, value) {
    await safeDbWrite(() => db.setSetting(key, value));
    state.settingsMap[key] = value;
    render();
  },

  async setTheme(themePref) {
    await safeDbWrite(() => db.setSetting('theme', themePref));
    state.settingsMap.theme = themePref;
    applyTheme(themePref);
    render();
  },

  async toggleThemeQuick() {
    const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
    await actions.setTheme(next);
  },

  async setLanguage(lang) {
    setLang(lang);
    await safeDbWrite(() => db.setSetting('language', lang));
    state.settingsMap.language = lang;
    render();
  },

  async saveTaskAndSync(task) {
    await safeDbWrite(() => db.putItem('tasks', task));
    const idx = state.tasks.findIndex((x) => x.id === task.id);
    if (idx >= 0) state.tasks[idx] = task;
    else state.tasks.push(task);

    const est = Number(task.estimatedHours) || 0;
    const doneH = Number(task.completedHours) || 0;
    const shouldPrune = task.status === 'done' || (est > 0 && doneH >= est);
    const todayStr = toDateStr();

    const toKeep = [];
    let sessionsMutated = false;
    for (const s of state.studySessions) {
      if (s.taskId === task.id && s.status === 'planned' && s.date >= todayStr) {
        if (shouldPrune) {
          sessionsMutated = true;
          continue;
        }
        if (s.title !== task.title || s.courseId !== task.courseId) {
          toKeep.push({ ...s, title: task.title, courseId: task.courseId });
          sessionsMutated = true;
          continue;
        }
      }
      toKeep.push(s);
    }
    if (sessionsMutated) {
      await safeDbWrite(() => db.replaceStore('studySessions', toKeep));
      state.studySessions = toKeep;
    }
    state.ui.planOutdated = true;
    render();
  },

  async deleteTaskAndSessions(taskId) {
    await safeDbWrite(() => db.deleteTaskTransaction(taskId));
    await refreshStateFromDB();
    if (timer.state.taskId === taskId) {
      timer.setContext({ taskId: '', studySessionId: '' });
    }
    state.ui.planOutdated = true;
    render();
  },

  async regenerateStudyPlan({ silent = false } = {}) {
    // Re-read fresh sessions from DB to avoid clobbering concurrent completions
    const freshSessions = await db.getAll('studySessions');
    const todayStr = toDateStr();
    const activeSnap = timer.getSnapshot();
    const result = generateStudyPlan({
      courses: state.courses,
      tasks: state.tasks,
      timetable: state.timetable,
      existingSessions: freshSessions,
      availability: state.settingsMap.availability || DEFAULT_AVAILABILITY,
      todayStr,
      nowTimeStr: nowTimeStr(),
      activeSessionId: activeSnap.status !== 'idle' ? activeSnap.studySessionId : null,
    });

    const merged = [...result.keptSessions, ...result.newSessions];
    await safeDbWrite(() => db.replaceStore('studySessions', merged));
    await safeDbWrite(() => db.setSetting('lastPlanWarnings', result.warnings));
    state.studySessions = merged;
    state.ui.lastPlanWarnings = result.warnings;
    state.settingsMap.lastPlanWarnings = result.warnings;
    state.ui.planOutdated = false;

    if (!silent) {
      if (result.summary.rescheduledCount > 0) {
        showToast(
          t('planRescheduledToast', {
            count: result.summary.sessionCount,
            missed: result.summary.rescheduledCount,
          })
        );
      } else {
        showToast(
          t('planGeneratedToast', {
            count: result.summary.sessionCount,
            days: result.summary.daysCovered,
          })
        );
      }
    }
    render();
  },

  async toggleTaskStatus(taskId) {
    const tk = state.tasks.find((x) => x.id === taskId);
    if (!tk) return;
    const nextStatus = tk.status === 'done' ? 'todo' : 'done';
    await actions.saveTaskAndSync({ ...tk, status: nextStatus });
  },

  async completeStudySession(sessionId) {
    if (inFlightSessions.has(sessionId)) return;
    const sess = state.studySessions.find((s) => s.id === sessionId);
    if (!sess || sess.status === 'completed' || sess.status === 'missed') return;
    inFlightSessions.add(sessionId);

    try {
      const updatedSession = { ...sess, status: 'completed', actualMinutes: sess.durationMinutes };
      let updatedTask = null;
      if (sess.taskId) {
        const tk = state.tasks.find((x) => x.id === sess.taskId);
        if (tk) {
          const nextH = roundTo((Number(tk.completedHours) || 0) + (Number(sess.durationMinutes) || 0) / 60, 2);
          updatedTask = { ...tk, completedHours: nextH, status: tk.status === 'todo' ? 'in_progress' : tk.status };
        }
      }
      const nowIso = new Date().toISOString();
      const focusLog = {
        id: generateId('foc'),
        courseId: sess.courseId || '',
        taskId: sess.taskId || '',
        studySessionId: sess.id,
        mode: 'custom',
        plannedMinutes: sess.durationMinutes,
        actualMinutes: sess.durationMinutes,
        completed: true,
        startedAt: nowIso,
        endedAt: nowIso,
        note: sess.title,
      };

      await safeDbWrite(() =>
        db.completeStudySessionTransaction({ updatedSession, updatedTask, focusLog })
      );

      const sIdx = state.studySessions.findIndex((s) => s.id === sess.id);
      if (sIdx >= 0) state.studySessions[sIdx] = updatedSession;
      if (updatedTask) {
        const tIdx = state.tasks.findIndex((x) => x.id === updatedTask.id);
        if (tIdx >= 0) state.tasks[tIdx] = updatedTask;
      }
      state.focusLogs.push(focusLog);
      showToast(t('completed'));
      render();
    } finally {
      inFlightSessions.delete(sessionId);
    }
  },

  async quickLogAttendance(courseId, status, timetableId = '') {
    const rec = {
      id: generateId('att'),
      courseId,
      date: toDateStr(),
      timetableId: timetableId || '',
      status,
      note: '',
    };
    await actions.saveItem('attendance', rec);
    showToast(t('markedAttendance'));
  },

  startFocusForSession(session) {
    const snap = timer.getSnapshot();
    if (snap.status !== 'idle' && snap.elapsedSeconds >= 30) {
      if (!confirm(t('timerDiscardConfirm'))) return;
    }
    timer.startSessionFromPlan(session);
    actions.navigate('focus');
  },

  startFocusForTask(task) {
    const snap = timer.getSnapshot();
    if (snap.status !== 'idle' && snap.elapsedSeconds >= 30) {
      if (!confirm(t('timerDiscardConfirm'))) return;
    }
    timer.setMode('pomodoro');
    timer.setContext({
      courseId: task.courseId || '',
      taskId: task.id,
      studySessionId: '',
      note: task.title,
    });
    actions.navigate('focus');
  },

  async loadSampleSemester({ skipConfirm = false } = {}) {
    if (!skipConfirm && hasAnyUserData()) {
      if (!confirm(t('loadSampleConfirm'))) return;
    }
    const lang = getLang();
    const sample = buildSampleSemester(lang, toDateStr());
    await safeDbWrite(() => db.replaceAllData(sample));
    resetTransientState();
    await refreshStateFromDB();
    showToast(t('sampleLoaded'));
    render();
  },

  async clearAllData() {
    const keepLang = getLang();
    const keepTheme = state.settingsMap.theme || 'system';
    await safeDbWrite(() => db.clearAllData({ language: keepLang, theme: keepTheme }));
    resetTransientState();
    await refreshStateFromDB();
    showToast(t('dataClearedToast'));
    render();
  },

  async exportBackupFile() {
    try {
      const backup = await db.exportBackup();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studypulse-backup-${toDateStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      await actions.setSetting('lastBackupAt', new Date().toISOString());
      showToast(t('backupExportedToast'));
    } catch (err) {
      console.error('Backup export failed:', err);
      showToast(t('dbWriteError'), 'error');
    }
  },

  async importBackupData(payload, mode = 'replace') {
    await safeDbWrite(() => db.importBackup(payload, mode));
    if (mode === 'replace') resetTransientState();
    await refreshStateFromDB();
    if (state.settingsMap.language) setLang(state.settingsMap.language);
    if (state.settingsMap.theme) applyTheme(state.settingsMap.theme);
    showToast(t('backupImportedToast'));
    render();
  },

  canInstallPwa: () => Boolean(deferredInstallPrompt),
  isStandalone: () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true,
  async triggerInstallPrompt() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    render();
  },
};

const app = { state, actions };

function getHeaderTitle() {
  const r = state.route;
  if (r === 'schedule') {
    if (state.subtab === 'timetable') return t('navTimetable');
    if (state.subtab === 'tasks') return t('navTasks');
    return t('navAutoPlan');
  }
  if (r === 'focus') return t('navFocus');
  if (r === 'tools') {
    if (state.subtab === 'courses') return t('navCourses');
    if (state.subtab === 'notes') return t('navNotes');
    return t('navFlashcards');
  }
  if (r === 'insights') {
    if (state.subtab === 'gpa') return t('navGpa');
    if (state.subtab === 'attendance') return t('navAttendance');
    if (state.subtab === 'settings') return t('navSettings');
    return t('navCharts');
  }
  return t('appName');
}

function renderShellChrome() {
  const lang = getLang();
  const dark = getEffectiveTheme() === 'dark';
  const dueCards = state.flashcards.filter((c) => isCardDue(c, toDateStr())).length;
  const pendingTasks = state.tasks.filter((tk) => tk.status !== 'done').length;

  const sidebarEl = document.getElementById('app-sidebar');
  if (sidebarEl) {
    const isNav = (route, sub = null) =>
      state.route === route && (sub === null || state.subtab === sub);

    sidebarEl.innerHTML = `
      <div class="sidebar-brand">
        <div class="brand-mark">${icon('sparkles', 20)}</div>
        <div>
          <div class="brand-title">${escapeHtml(t('appName'))}</div>
          <div class="brand-sub">${escapeHtml(t('appTagline'))}</div>
        </div>
      </div>

      <nav class="sidebar-nav" aria-label="Main navigation">
        <button class="nav-item ${isNav('dashboard') ? 'active' : ''}" data-nav="dashboard">
          ${icon('home', 18)} <span>${escapeHtml(t('navDashboard'))}</span>
        </button>

        <div class="sidebar-group-label">${escapeHtml(t('navSchedule'))}</div>
        <button class="nav-item ${isNav('schedule', 'plan') ? 'active' : ''}" data-nav="schedule" data-sub="plan">
          ${icon('sparkles', 18)} <span>${escapeHtml(t('navAutoPlan'))}</span>
        </button>
        <button class="nav-item ${isNav('schedule', 'timetable') ? 'active' : ''}" data-nav="schedule" data-sub="timetable">
          ${icon('calendar', 18)} <span>${escapeHtml(t('navTimetable'))}</span>
        </button>
        <button class="nav-item ${isNav('schedule', 'tasks') ? 'active' : ''}" data-nav="schedule" data-sub="tasks">
          ${icon('checkSquare', 18)} <span>${escapeHtml(t('navTasks'))}</span>
          ${pendingTasks > 0 ? `<span class="nav-badge">${pendingTasks}</span>` : ''}
        </button>

        <div class="sidebar-group-label">${escapeHtml(t('navTools'))}</div>
        <button class="nav-item ${isNav('focus') ? 'active' : ''}" data-nav="focus">
          ${icon('clock', 18)} <span>${escapeHtml(t('navFocus'))}</span>
        </button>
        <button class="nav-item ${isNav('tools', 'flashcards') ? 'active' : ''}" data-nav="tools" data-sub="flashcards">
          ${icon('cards', 18)} <span>${escapeHtml(t('navFlashcards'))}</span>
          ${dueCards > 0 ? `<span class="nav-badge">${dueCards}</span>` : ''}
        </button>
        <button class="nav-item ${isNav('tools', 'notes') ? 'active' : ''}" data-nav="tools" data-sub="notes">
          ${icon('fileText', 18)} <span>${escapeHtml(t('navNotes'))}</span>
        </button>
        <button class="nav-item ${isNav('tools', 'courses') ? 'active' : ''}" data-nav="tools" data-sub="courses">
          ${icon('book', 18)} <span>${escapeHtml(t('navCourses'))}</span>
        </button>

        <div class="sidebar-group-label">${escapeHtml(t('navInsights'))}</div>
        <button class="nav-item ${isNav('insights', 'charts') ? 'active' : ''}" data-nav="insights" data-sub="charts">
          ${icon('chart', 18)} <span>${escapeHtml(t('navCharts'))}</span>
        </button>
        <button class="nav-item ${isNav('insights', 'gpa') ? 'active' : ''}" data-nav="insights" data-sub="gpa">
          ${icon('graduation', 18)} <span>${escapeHtml(t('navGpa'))}</span>
        </button>
        <button class="nav-item ${isNav('insights', 'attendance') ? 'active' : ''}" data-nav="insights" data-sub="attendance">
          ${icon('userCheck', 18)} <span>${escapeHtml(t('navAttendance'))}</span>
        </button>
        <button class="nav-item ${isNav('insights', 'settings') ? 'active' : ''}" data-nav="insights" data-sub="settings">
          ${icon('settings', 18)} <span>${escapeHtml(t('navSettings'))}</span>
        </button>
      </nav>
    `;

    sidebarEl.querySelectorAll('[data-nav]').forEach((b) => {
      b.addEventListener('click', () => actions.navigate(b.dataset.nav, b.dataset.sub || null));
    });
  }

  const headerEl = document.getElementById('app-header');
  if (headerEl) {
    headerEl.innerHTML = `
      <div class="header-brand-mobile">
        <div class="brand-mark-sm">${icon('sparkles', 16)}</div>
        <h1 class="header-title">${escapeHtml(getHeaderTitle())}</h1>
      </div>

      <div class="header-actions">
        <span id="header-offline-pill" class="badge badge-warning" ${navigator.onLine ? 'hidden' : ''} title="${escapeHtml(t('offlineTooltip'))}">${escapeHtml(t('offlinePill'))}</span>
        <button id="header-timer-pill" class="timer-pill" hidden aria-label="${escapeHtml(t('focusTitle'))}">
          <span class="pulse-dot"></span>
          <span id="header-timer-text">25:00</span>
        </button>
        ${
          actions.canInstallPwa() && !actions.isStandalone()
            ? `<button class="icon-btn" id="btn-header-install" aria-label="${escapeHtml(t('installApp'))}" title="${escapeHtml(t('installApp'))}">${icon('install', 19)}</button>`
            : ''
        }
        <button class="icon-btn" id="btn-global-search" aria-label="${escapeHtml(t('searchTitle'))}" title="${escapeHtml(t('searchTitle'))} (Ctrl+K)">
          ${icon('search', 19)}
        </button>
        <button class="lang-btn" id="btn-toggle-lang" aria-label="${escapeHtml(t('toggleLang'))}" title="${escapeHtml(t('toggleLang'))}">
          ${lang === 'ar' ? 'EN' : 'عربي'}
        </button>
        <button class="icon-btn" id="btn-toggle-theme" aria-label="${escapeHtml(t('toggleTheme'))}" title="${escapeHtml(t('toggleTheme'))}">
          ${icon(dark ? 'sun' : 'moon', 19)}
        </button>
      </div>
    `;

    headerEl.querySelector('#header-timer-pill')?.addEventListener('click', () => actions.navigate('focus'));
    headerEl.querySelector('#btn-header-install')?.addEventListener('click', () => actions.triggerInstallPrompt());
    headerEl.querySelector('#btn-global-search')?.addEventListener('click', () => openSearchModal(app));
    headerEl.querySelector('#btn-toggle-lang')?.addEventListener('click', () => actions.setLanguage(lang === 'ar' ? 'en' : 'ar'));
    headerEl.querySelector('#btn-toggle-theme')?.addEventListener('click', () => actions.toggleThemeQuick());
  }

  const bottomNavEl = document.getElementById('app-bottom-nav');
  if (bottomNavEl) {
    const items = [
      { route: 'dashboard', sub: null, icon: 'home', label: t('navDashboard') },
      { route: 'schedule', sub: 'plan', icon: 'calendar', label: t('navSchedule') },
      { route: 'focus', sub: null, icon: 'clock', label: t('navFocus') },
      { route: 'tools', sub: 'flashcards', icon: 'layers', label: t('navTools') },
      { route: 'insights', sub: 'charts', icon: 'chart', label: t('navInsights') },
    ];
    bottomNavEl.innerHTML = items
      .map(
        (it) => `
      <button class="bottom-nav-btn ${state.route === it.route ? 'active' : ''}" data-bnav="${it.route}" data-bsub="${it.sub || ''}" aria-current="${state.route === it.route ? 'page' : 'false'}">
        ${icon(it.icon, 20)}
        <span>${escapeHtml(it.label)}</span>
      </button>`
      )
      .join('');

    bottomNavEl.querySelectorAll('[data-bnav]').forEach((b) => {
      b.addEventListener('click', () => {
        const targetRoute = b.dataset.bnav;
        const preserveSub = state.route === targetRoute ? state.subtab : (b.dataset.bsub || null);
        actions.navigate(targetRoute, preserveSub);
      });
    });
  }

  updateFocusTimerDisplay(timer.getSnapshot());
}

function render() {
  renderShellChrome();
  const mainEl = document.getElementById('app-main');
  if (!mainEl) return;

  if (state.route === 'schedule') renderScheduleView(mainEl, app);
  else if (state.route === 'focus') renderFocusView(mainEl, app);
  else if (state.route === 'tools') renderToolsView(mainEl, app);
  else if (state.route === 'insights') renderInsightsView(mainEl, app);
  else renderDashboardView(mainEl, app);
}

function parseHashRoute() {
  const hash = (window.location.hash || '').replace(/^#/, '');
  if (!hash) return;
  const [route, subtab] = hash.split('/');
  const validRoutes = ['dashboard', 'schedule', 'focus', 'tools', 'insights'];
  if (validRoutes.includes(route)) {
    state.route = route;
    state.subtab = subtab || null;
  }
}

async function bootstrap() {
  await refreshStateFromDB();

  const savedLang = state.settingsMap.language || (navigator.language?.startsWith('ar') ? 'ar' : 'en');
  setLang(savedLang);
  applyTheme(state.settingsMap.theme || 'system');

  parseHashRoute();

  // Request persistent storage on Android/Chrome so IndexedDB is protected from eviction
  db.requestPersistentStorage().then(async () => {
    state.storageStatus = await db.getStorageStatus();
    if (state.route === 'insights' && state.subtab === 'settings') render();
  });

  // Auto-detect and reschedule past missed planned sessions silently on startup if any exist
  const todayStr = toDateStr();
  const hasPastMissed = state.studySessions.some((s) => s.status === 'planned' && s.date < todayStr);
  if (hasPastMissed) {
    await actions.regenerateStudyPlan({ silent: true });
  } else {
    render();
  }

  // Restore focus timer AFTER IndexedDB state, settings, and language are ready!
  timer.restore();

  // Re-sync when returning to tab & re-acquire Wake Lock if focus timer is active
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const snap = timer.getSnapshot();
      if (snap.status === 'running') timer.acquireWakeLock();
      updateFocusTimerDisplay(snap);
      render();
    }
  });

  const syncOnlineBadge = () => {
    const el = document.getElementById('header-offline-pill');
    if (el) el.hidden = navigator.onLine;
  };
  window.addEventListener('online', syncOnlineBadge);
  window.addEventListener('offline', syncOnlineBadge);

  // Cross-tab DB mutation sync
  if (syncChannel) {
    syncChannel.onmessage = async (ev) => {
      if (ev.data?.type === 'db-updated') {
        await refreshStateFromDB();
        render();
      }
    };
  }

  // Warn before closing tab if modal has unsaved form edits
  window.addEventListener('beforeunload', (e) => {
    if (modalIsDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearchModal(app);
    } else if (e.key === 'Escape') {
      const backdrop = document.getElementById('modal-backdrop');
      if (backdrop && !backdrop.hidden) closeModal();
    }
  });

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if ((state.settingsMap.theme || 'system') === 'system') applyTheme('system');
    });
  }

  window.addEventListener('hashchange', () => {
    parseHashRoute();
    render();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    render();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    db.requestPersistentStorage().then(async () => {
      state.storageStatus = await db.getStorageStatus();
      render();
    });
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

bootstrap().catch((err) => {
  console.error('StudyPulse bootstrap failed:', err);
  const mainEl = document.getElementById('app-main');
  if (mainEl) {
    mainEl.innerHTML = `<div class="banner banner-danger">Failed to initialize local database: ${escapeHtml(err.message)}</div>`;
  }
});
