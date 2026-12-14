import test from 'node:test';
import assert from 'node:assert/strict';
import { FocusTimerEngine, formatClock } from '../js/timer.js';

test('DAT-07: countdown timer caps elapsed time when device sleeps for hours', () => {
  const engine = new FocusTimerEngine({
    getConfig: () => ({ focusMinutes: 25, shortBreak: 5, longBreak: 15, soundEnabled: false }),
  });
  engine.setMode('pomodoro');
  engine.state.status = 'running';
  const startMs = Date.now() - 6 * 3600 * 1000; // 6 hours ago
  engine.state.startedAt = new Date(startMs).toISOString();
  engine.state.lastTickEpoch = startMs;

  const snap = engine.getSnapshot(startMs + 6 * 3600 * 1000);
  assert.equal(snap.remainingSeconds, 0);
  assert.equal(snap.elapsedSeconds, 25 * 60, 'Elapsed must be capped to 25m, never 6h');
  assert.equal(snap.effectiveEndedAt, new Date(startMs + 25 * 60 * 1000).toISOString());
});

test('formatClock formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(125), '02:05');
  assert.equal(formatClock(3665), '01:01:05');
});
