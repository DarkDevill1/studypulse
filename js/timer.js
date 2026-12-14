/**
 * Focus Timer Engine with reload persistence, sleep-capped countdown elapsed time,
 * cross-tab sync, and offline Web Audio chime.
 * Supports Pomodoro, Short Break, Long Break, Custom Timer, and Stopwatch.
 */

const STORAGE_KEY = 'studypulse_active_timer_v1';
const LAST_DONE_KEY = 'studypulse_last_completed_uid_v1';

export const DEFAULT_POMODORO = {
  focusMinutes: 25,
  shortBreak: 5,
  longBreak: 15,
  cyclesBeforeLong: 4,
  soundEnabled: true,
};

export function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.13);
      gain.gain.setValueAtTime(0.001, now + i * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.13 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.13 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.13);
      osc.stop(now + i * 0.13 + 0.5);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch (_) {
    // AudioContext may be blocked until user interaction
  }
}

export class FocusTimerEngine {
  constructor({ onTick, onComplete, getConfig, onStorageError, onShortDiscard }) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.getConfig = getConfig;
    this.onStorageError = onStorageError;
    this.onShortDiscard = onShortDiscard;
    this.intervalId = null;
    this.wakeLock = null;

    this.state = {
      sessionUid: '',
      mode: 'pomodoro',
      status: 'idle',
      plannedSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      elapsedSeconds: 0,
      startedAt: null,
      lastTickEpoch: null,
      courseId: '',
      taskId: '',
      studySessionId: '',
      note: '',
      completedCycles: 0,
    };

    // Multi-tab sync via storage event
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
          this.syncFromRaw(e.newValue);
        }
      });
    }
  }

  getSnapshot(now = Date.now()) {
    let remaining = this.state.remainingSeconds;
    let elapsed = this.state.elapsedSeconds;
    let effectiveEndedAt = null;

    if (this.state.status === 'running' && this.state.lastTickEpoch) {
      const rawDelta = Math.max(0, Math.floor((now - this.state.lastTickEpoch) / 1000));
      if (this.state.mode !== 'stopwatch') {
        // Cap delta to remainingSeconds so sleeping the device never logs 6 hours for a 25m Pomodoro
        const cappedDelta = Math.min(rawDelta, remaining);
        elapsed += cappedDelta;
        remaining = Math.max(0, remaining - cappedDelta);
        if (remaining === 0) {
          effectiveEndedAt = new Date(this.state.lastTickEpoch + cappedDelta * 1000).toISOString();
        }
      } else {
        elapsed += rawDelta;
      }
    }

    return {
      ...this.state,
      remainingSeconds: remaining,
      elapsedSeconds: elapsed,
      effectiveEndedAt,
    };
  }

  persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      if (this.onStorageError) this.onStorageError(err);
    }
  }

  syncFromRaw(raw) {
    try {
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      this.state = { ...this.state, ...saved };
      if (this.state.status === 'running') this.startLoop();
      else this.stopLoop();
      this.emitTick();
    } catch (_) {
      // Ignore corrupt payload
    }
  }

  /**
   * Explicitly called by app bootstrap AFTER IndexedDB state & settings load.
   */
  restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== 'object') return;
      this.state = { ...this.state, ...saved };

      if (this.state.status === 'running' && this.state.lastTickEpoch) {
        const snap = this.getSnapshot();
        this.state.elapsedSeconds = snap.elapsedSeconds;
        this.state.remainingSeconds = snap.remainingSeconds;
        this.state.lastTickEpoch = Date.now();
        if (this.state.mode !== 'stopwatch' && this.state.remainingSeconds <= 0) {
          this.finish(true, snap.effectiveEndedAt);
        } else {
          this.startLoop();
        }
      }
      this.emitTick();
    } catch (_) {
      // Ignore corrupt saved timer
    }
  }

  setMode(mode, customMinutes = null) {
    this.stopLoop();
    const cfg = this.getConfig ? this.getConfig() : DEFAULT_POMODORO;
    let mins = cfg.focusMinutes || 25;
    if (mode === 'short_break') mins = cfg.shortBreak || 5;
    else if (mode === 'long_break') mins = cfg.longBreak || 15;
    else if (mode === 'custom') mins = Math.max(1, Math.min(240, Number(customMinutes) || 45));
    else if (mode === 'stopwatch') mins = 0;

    this.state = {
      ...this.state,
      sessionUid: '',
      mode,
      status: 'idle',
      plannedSeconds: mins * 60,
      remainingSeconds: mins * 60,
      elapsedSeconds: 0,
      startedAt: null,
      lastTickEpoch: null,
    };
    this.persist();
    this.emitTick();
  }

  setContext({ courseId, taskId, studySessionId, note } = {}) {
    if (courseId !== undefined) this.state.courseId = courseId;
    if (taskId !== undefined) this.state.taskId = taskId;
    if (studySessionId !== undefined) this.state.studySessionId = studySessionId;
    if (note !== undefined) this.state.note = note;
    this.persist();
  }

  startSessionFromPlan(session) {
    const mins = Math.max(5, Number(session.durationMinutes) || 50);
    this.setMode('custom', mins);
    this.setContext({
      courseId: session.courseId || '',
      taskId: session.taskId || '',
      studySessionId: session.id || '',
      note: session.title || '',
    });
    this.start();
  }

  start() {
    if (this.state.status === 'running') return;
    if (!this.state.startedAt) {
      this.state.startedAt = new Date().toISOString();
      this.state.sessionUid = `ts_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }
    this.state.status = 'running';
    this.state.lastTickEpoch = Date.now();
    this.persist();
    this.startLoop();
    this.emitTick();
  }

  pause() {
    if (this.state.status !== 'running') return;
    const snap = this.getSnapshot();
    this.state.remainingSeconds = snap.remainingSeconds;
    this.state.elapsedSeconds = snap.elapsedSeconds;
    this.state.status = 'paused';
    this.state.lastTickEpoch = null;
    this.stopLoop();
    this.persist();
    this.emitTick();
  }

  reset({ clearContext = false } = {}) {
    this.stopLoop();
    this.state.sessionUid = '';
    this.state.status = 'idle';
    this.state.remainingSeconds = this.state.plannedSeconds;
    this.state.elapsedSeconds = 0;
    this.state.startedAt = null;
    this.state.lastTickEpoch = null;
    if (clearContext) {
      this.state.courseId = '';
      this.state.taskId = '';
      this.state.studySessionId = '';
      this.state.note = '';
    }
    this.persist();
    this.emitTick();
  }

  finish(completed = true, overrideEndedAt = null) {
    const snap = this.getSnapshot();
    this.stopLoop();

    // Cross-tab deduplication: ensure two tabs don't both log the same sessionUid
    const uid = snap.sessionUid;
    if (uid && typeof localStorage !== 'undefined') {
      try {
        if (localStorage.getItem(LAST_DONE_KEY) === uid) {
          this.reset();
          return;
        }
        localStorage.setItem(LAST_DONE_KEY, uid);
      } catch (_) { /* ignore */ }
    }

    const actualMinutes = snap.elapsedSeconds >= 30 ? Math.max(1, Math.round(snap.elapsedSeconds / 60)) : 0;
    const plannedMinutes =
      snap.mode === 'stopwatch' ? Math.max(1, actualMinutes) : Math.max(1, Math.round(snap.plannedSeconds / 60));

    const payload = {
      mode: snap.mode,
      courseId: snap.courseId || '',
      taskId: snap.taskId || '',
      studySessionId: snap.studySessionId || '',
      plannedMinutes,
      actualMinutes,
      completed,
      startedAt: snap.startedAt || new Date().toISOString(),
      endedAt: overrideEndedAt || snap.effectiveEndedAt || new Date().toISOString(),
      note: snap.note || '',
    };

    const cfg = this.getConfig ? this.getConfig() : DEFAULT_POMODORO;
    if (completed && actualMinutes > 0 && cfg.soundEnabled !== false) {
      playCompletionChime();
    }

    if (completed && actualMinutes > 0 && snap.mode === 'pomodoro') {
      this.state.completedCycles = (this.state.completedCycles || 0) + 1;
    }

    this.state.sessionUid = '';
    this.state.status = 'idle';
    this.state.remainingSeconds = this.state.plannedSeconds;
    this.state.elapsedSeconds = 0;
    this.state.startedAt = null;
    this.state.lastTickEpoch = null;
    this.state.studySessionId = '';
    this.persist();
    this.emitTick();

    if (payload.actualMinutes > 0 && this.onComplete) {
      this.onComplete(payload);
    } else if (payload.actualMinutes === 0 && this.onShortDiscard) {
      this.onShortDiscard();
    }
  }

  async acquireWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener?.('release', () => {
          this.wakeLock = null;
        });
      }
    } catch (_) {
      // Wake Lock optional / unsupported or denied
    }
  }

  releaseWakeLock() {
    try {
      if (this.wakeLock) {
        this.wakeLock.release().catch(() => {});
        this.wakeLock = null;
      }
    } catch (_) {
      this.wakeLock = null;
    }
  }

  startLoop() {
    this.stopLoop();
    this.acquireWakeLock();
    this.intervalId = setInterval(() => {
      const snap = this.getSnapshot();
      this.emitTick(snap);
      if (snap.mode !== 'stopwatch' && snap.remainingSeconds <= 0) {
        this.finish(true, snap.effectiveEndedAt);
      }
    }, 500);
  }

  stopLoop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.releaseWakeLock();
  }

  emitTick(snap) {
    if (this.onTick) this.onTick(snap || this.getSnapshot());
  }
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
