/**
 * Automatic Study Plan Engine & Missed Session Rescheduler.
 * Pure, deterministic module — zero DOM/IndexedDB side effects.
 *
 * Features:
 * - Merges overlapping availability windows cleanly
 * - Avoids weekly timetable classes (+ buffer), exam hall hours (+ prep buffer), and locked sessions
 * - Detects & reschedules missed sessions while preserving rescheduledFrom badges across regenerations
 * - EDF slack protection so tight deadlines are never starved by distant exams
 * - Multi-day spaced distribution & course-level cognitive interleaving
 */

import {
  addDays,
  clamp,
  diffDays,
  generateId,
  getDayOfWeek,
  minutesToTime,
  timeToMinutes,
  toDateStr,
} from './utils.js';

export const DEFAULT_AVAILABILITY = {
  sessionMinutes: 50,
  breakMinutes: 10,
  maxDailyHours: 4,
  classBufferMinutes: 15,
  // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  days: {
    0: [{ start: '16:00', end: '21:30' }],
    1: [{ start: '16:00', end: '21:30' }],
    2: [{ start: '16:00', end: '21:30' }],
    3: [{ start: '16:00', end: '21:30' }],
    4: [{ start: '16:00', end: '21:30' }],
    5: [{ start: '10:00', end: '13:00' }, { start: '15:00', end: '20:00' }],
    6: [{ start: '10:00', end: '13:00' }, { start: '15:00', end: '20:00' }],
  },
};

function safeFinite(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Merge overlapping or adjacent minute intervals [{ start, end }].
 */
export function mergeIntervals(intervals = []) {
  const clean = intervals
    .filter((iv) => iv && Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start)
    .map((iv) => ({ start: iv.start, end: iv.end }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (clean.length <= 1) return clean;
  const merged = [clean[0]];
  for (let i = 1; i < clean.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = clean[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

export function normalizeAvailability(input) {
  const base = {
    sessionMinutes: clamp(safeFinite(input?.sessionMinutes, DEFAULT_AVAILABILITY.sessionMinutes), 20, 120),
    breakMinutes: clamp(safeFinite(input?.breakMinutes, DEFAULT_AVAILABILITY.breakMinutes), 0, 30),
    maxDailyHours: clamp(safeFinite(input?.maxDailyHours, DEFAULT_AVAILABILITY.maxDailyHours), 1, 14),
    classBufferMinutes: clamp(safeFinite(input?.classBufferMinutes, DEFAULT_AVAILABILITY.classBufferMinutes), 0, 45),
    days: {},
  };

  for (let d = 0; d < 7; d++) {
    const raw = input?.days?.[d] ?? input?.days?.[String(d)] ?? DEFAULT_AVAILABILITY.days[d];
    const parsed = Array.isArray(raw)
      ? raw
          .filter((w) => w && w.start && w.end)
          .map((w) => ({ start: timeToMinutes(w.start), end: timeToMinutes(w.end) }))
          .filter((iv) => iv.end > iv.start)
      : [];
    base.days[d] = mergeIntervals(parsed).map((iv) => ({
      start: minutesToTime(iv.start),
      end: minutesToTime(iv.end),
    }));
  }
  return base;
}

/**
 * Detect overlapping timetable entries on the same day of week.
 */
export function detectTimetableConflicts(timetable = [], candidate) {
  if (!candidate) return [];
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);
  if (cEnd <= cStart) return [];

  return timetable.filter((entry) => {
    if (candidate.id && entry.id === candidate.id) return false;
    if (Number(entry.dayOfWeek) !== Number(candidate.dayOfWeek)) return false;
    const eStart = timeToMinutes(entry.startTime);
    const eEnd = timeToMinutes(entry.endTime);
    return cStart < eEnd && eStart < cEnd;
  });
}

/**
 * Subtract a list of blocked intervals [{start, end}] (in minutes) from available intervals.
 * Merges available intervals first so overlapping windows never double-book.
 */
export function subtractIntervals(available, blocked) {
  let result = mergeIntervals(available);

  for (const b of blocked) {
    if (!b || b.end <= b.start) continue;
    const next = [];
    for (const iv of result) {
      if (b.end <= iv.start || b.start >= iv.end) {
        next.push(iv);
      } else {
        if (b.start > iv.start) next.push({ start: iv.start, end: b.start });
        if (b.end < iv.end) next.push({ start: b.end, end: iv.end });
      }
    }
    result = next;
  }
  return result.filter((iv) => iv.end > iv.start);
}

/**
 * Estimate default required study hours if the student didn't specify estimatedHours.
 */
export function estimateDefaultHours(task, course) {
  const diff = clamp(Number(task?.difficulty) || Number(course?.difficulty) || 3, 1, 5);
  const mult = {
    exam: 2.5,
    project: 2.0,
    assignment: 1.0,
    quiz: 1.0,
  }[task?.type] || 1.0;
  return Math.max(1, Math.round(diff * mult * 2) / 2);
}

/**
 * Compute free minute intervals for a specific calendar date.
 */
export function getFreeWindowsForDate({
  dateStr,
  availability,
  timetable = [],
  lockedSessions = [],
  examTasks = [],
  todayStr,
  nowTimeStr = null,
}) {
  const dow = getDayOfWeek(dateStr);
  const rawWindows = (availability.days[dow] || []).map((w) => ({
    start: timeToMinutes(w.start),
    end: timeToMinutes(w.end),
  }));

  if (rawWindows.length === 0) return [];

  const blocked = [];

  // If scheduling for today, block everything prior to now (rounded up to next 15m)
  if (dateStr === todayStr && nowTimeStr) {
    const nowMin = timeToMinutes(nowTimeStr);
    const rounded = Math.ceil(nowMin / 15) * 15;
    if (rounded > 0) blocked.push({ start: 0, end: rounded });
  }

  // Block weekly timetable classes + transition buffer
  const buf = availability.classBufferMinutes || 0;
  for (const cls of timetable) {
    if (Number(cls.dayOfWeek) !== dow) continue;
    const s = Math.max(0, timeToMinutes(cls.startTime) - buf);
    const e = Math.min(1440, timeToMinutes(cls.endTime) + buf);
    blocked.push({ start: s, end: e });
  }

  // Block exam hall time (30m prep buffer before exam + 120m during exam)
  for (const ex of examTasks) {
    if (ex.type !== 'exam' || ex.status === 'done' || ex.dueDate !== dateStr || !ex.dueTime) continue;
    const exStart = timeToMinutes(ex.dueTime);
    blocked.push({
      start: Math.max(0, exStart - 30),
      end: Math.min(1440, exStart + 120),
    });
  }

  // Block existing locked (completed / manual / active timer) sessions + break buffer
  const sessBuf = Math.min(10, availability.breakMinutes || 0);
  for (const sess of lockedSessions) {
    if (sess.date !== dateStr) continue;
    const s = Math.max(0, timeToMinutes(sess.startTime) - sessBuf);
    const e = Math.min(1440, timeToMinutes(sess.endTime) + sessBuf);
    blocked.push({ start: s, end: e });
  }

  return subtractIntervals(rawWindows, blocked);
}

/**
 * Generate automatic study plan and reschedule any missed planned sessions.
 */
export function generateStudyPlan({
  courses = [],
  tasks = [],
  timetable = [],
  existingSessions = [],
  availability = DEFAULT_AVAILABILITY,
  todayStr = toDateStr(),
  nowTimeStr = null,
  maxHorizonDays = 42,
  activeSessionId = null,
}) {
  const cfg = normalizeAvailability(availability);
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const taskMap = new Map(tasks.map((tk) => [tk.id, tk]));
  const nowMin = nowTimeStr ? timeToMinutes(nowTimeStr) : null;

  // 1. Classify existing sessions: detect missed vs kept vs replaceable future auto sessions
  const updatedMissedSessions = [];
  const keptSessions = [];
  const missedDateByTask = new Map();
  const rescheduledCarryByTask = new Map();
  let newlyMissedCount = 0;

  for (const s of existingSessions) {
    if (s.status === 'completed' || s.status === 'missed' || s.status === 'rescheduled') {
      keptSessions.push(s);
      continue;
    }

    const isPastDate = s.date < todayStr;
    const isPastToday =
      s.date === todayStr &&
      nowMin !== null &&
      timeToMinutes(s.endTime) <= nowMin;

    if (s.status === 'planned' && (isPastDate || isPastToday)) {
      const marked = { ...s, status: 'missed' };
      updatedMissedSessions.push(marked);
      keptSessions.push(marked);
      newlyMissedCount += 1;
      if (s.taskId) {
        if (!missedDateByTask.has(s.taskId) || s.date < missedDateByTask.get(s.taskId)) {
          missedDateByTask.set(s.taskId, s.date);
        }
        rescheduledCarryByTask.set(s.taskId, (rescheduledCarryByTask.get(s.taskId) || 0) + 1);
      }
      continue;
    }

    // Preserve active timer session even if autoGenerated so completion still links cleanly
    if (activeSessionId && s.id === activeSessionId) {
      keptSessions.push(s);
      continue;
    }

    // Future manual sessions are preserved unless their linked task was deleted or completed
    if (!s.autoGenerated) {
      if (s.taskId) {
        const linkedTask = taskMap.get(s.taskId);
        if (!linkedTask || linkedTask.status === 'done') continue;
      }
      keptSessions.push(s);
      continue;
    }

    // Future autoGenerated planned session being replaced: carry forward any pending rescheduledFrom tag!
    if (s.status === 'planned' && s.autoGenerated && s.rescheduledFrom && s.taskId) {
      if (!missedDateByTask.has(s.taskId) || s.rescheduledFrom < missedDateByTask.get(s.taskId)) {
        missedDateByTask.set(s.taskId, s.rescheduledFrom);
      }
      rescheduledCarryByTask.set(s.taskId, (rescheduledCarryByTask.get(s.taskId) || 0) + 1);
    }
  }

  // Count future locked session minutes already committed per task
  const futureLockedMinutesByTask = new Map();
  for (const s of keptSessions) {
    if (s.status === 'planned' && s.date >= todayStr && s.taskId) {
      futureLockedMinutesByTask.set(
        s.taskId,
        (futureLockedMinutesByTask.get(s.taskId) || 0) + (Number(s.durationMinutes) || 0)
      );
    }
  }

  // 2. Build active work queue from incomplete tasks
  const workItems = [];
  let furthestDate = addDays(todayStr, 14);

  for (const task of tasks) {
    if (task.status === 'done') continue;
    if (!task.dueDate) continue;

    const dueTimeMin = task.dueTime ? timeToMinutes(task.dueTime) : 1439;
    const isPastTimeToday = task.dueDate === todayStr && nowMin !== null && dueTimeMin <= nowMin;
    const isOverdue = task.dueDate < todayStr || isPastTimeToday;

    // Skip exams that have already started/passed
    if (task.type === 'exam' && isOverdue) continue;

    const course = courseMap.get(task.courseId);
    const totalEstHours =
      Number(task.estimatedHours) > 0
        ? Number(task.estimatedHours)
        : estimateDefaultHours(task, course);
    const completedHours = Math.max(0, Number(task.completedHours) || 0);
    const lockedMin = futureLockedMinutesByTask.get(task.id) || 0;
    const remainingMin = Math.max(0, Math.round((totalEstHours - completedHours) * 60) - lockedMin);

    if (remainingMin < 15) continue;

    // Overdue assignments/projects get a 2-day emergency catch-up window
    const effectiveDueDate = isOverdue ? addDays(todayStr, 2) : task.dueDate;
    const cappedDueDate =
      diffDays(todayStr, effectiveDueDate) > maxHorizonDays - 1
        ? addDays(todayStr, maxHorizonDays - 1)
        : effectiveDueDate;

    if (cappedDueDate > furthestDate) furthestDate = cappedDueDate;

    const rescheduledRemaining = rescheduledCarryByTask.get(task.id) || 0;
    workItems.push({
      task,
      course,
      isOverdue,
      effectiveDueDate: cappedDueDate,
      dueTimeMin,
      remainingMin,
      missedFrom: rescheduledRemaining > 0 ? (missedDateByTask.get(task.id) || null) : null,
      rescheduledRemaining,
      difficulty: clamp(Number(task.difficulty) || Number(course?.difficulty) || 3, 1, 5),
      courseDifficulty: clamp(Number(course?.difficulty) || 3, 1, 5),
    });
  }

  const horizonDays = Math.min(maxHorizonDays, Math.max(1, diffDays(todayStr, furthestDate) + 1));
  const maxDailyMin = Math.round(cfg.maxDailyHours * 60);
  const blockMin = cfg.sessionMinutes;
  const breakMin = cfg.breakMinutes;
  const minUsableBlock = Math.min(15, blockMin);

  const lockedSessions = keptSessions.filter(
    (s) => s.status === 'completed' || s.status === 'planned'
  );
  const examTasks = tasks.filter((tk) => tk.type === 'exam' && tk.status !== 'done');

  // Precompute per-day free windows & daily budgets so we can compute exact EDF slack and usable days!
  const dayPlanMeta = [];
  for (let offset = 0; offset < horizonDays; offset++) {
    const dateStr = addDays(todayStr, offset);
    const existingDayMin = lockedSessions
      .filter((s) => s.date === dateStr)
      .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);
    const dailyBudget = Math.max(0, maxDailyMin - existingDayMin);
    const freeWindows =
      dailyBudget >= minUsableBlock
        ? getFreeWindowsForDate({
            dateStr,
            availability: cfg,
            timetable,
            lockedSessions,
            examTasks,
            todayStr,
            nowTimeStr,
          })
        : [];
    dayPlanMeta.push({ dateStr, dailyBudget, freeWindows });
  }

  // Helper: compute usable free minutes & usable days remaining for a work item from dayIndex onward
  function computeRemainingUsableCapacity(w, fromDayIdx, currentSlotMinLeft) {
    let totalMin = currentSlotMinLeft;
    let usableDays = currentSlotMinLeft >= minUsableBlock ? 1 : 0;

    for (let i = fromDayIdx + 1; i < dayPlanMeta.length; i++) {
      const dm = dayPlanMeta[i];
      if (dm.dateStr > w.effectiveDueDate) break;
      if (dm.dailyBudget < minUsableBlock || dm.freeWindows.length === 0) continue;

      let dayUsable = 0;
      for (const win of dm.freeWindows) {
        let end = win.end;
        if (!w.isOverdue && dm.dateStr === w.task.dueDate) {
          end = Math.min(end, w.dueTimeMin);
        }
        if (end - win.start >= minUsableBlock) {
          dayUsable += end - win.start;
        }
      }
      dayUsable = Math.min(dayUsable, dm.dailyBudget);
      if (dayUsable >= minUsableBlock) {
        totalMin += dayUsable;
        usableDays += 1;
      }
    }
    return { totalMin, usableDays };
  }

  const newSessions = [];

  // 3. Allocate day-by-day with EDF slack protection, spaced pacing & course interleaving
  for (let dayIdx = 0; dayIdx < dayPlanMeta.length; dayIdx++) {
    const activeWork = workItems.filter((w) => w.remainingMin >= 15);
    if (activeWork.length === 0) break;

    const { dateStr, freeWindows } = dayPlanMeta[dayIdx];
    let dailyBudgetLeft = dayPlanMeta[dayIdx].dailyBudget;
    if (dailyBudgetLeft < minUsableBlock || freeWindows.length === 0) continue;

    let lastInterleaveKey = null;
    const minutesPerTaskToday = new Map();

    for (let wIdx = 0; wIdx < freeWindows.length; wIdx++) {
      const win = freeWindows[wIdx];
      let cursor = win.start;

      while (cursor + minUsableBlock <= win.end && dailyBudgetLeft >= minUsableBlock) {
        const availableSlot = Math.min(win.end - cursor, dailyBudgetLeft);

        const eligible = workItems.filter((w) => {
          if (w.remainingMin < 15) return false;
          if (dateStr > w.effectiveDueDate) return false;
          if (!w.isOverdue && dateStr === w.task.dueDate && cursor + minUsableBlock > w.dueTimeMin) {
            return false;
          }
          return true;
        });

        if (eligible.length === 0) break;

        // Remaining usable minutes today (for slack computation)
        const restOfTodayForItem = (w) => {
          let mins = 0;
          for (let j = wIdx; j < freeWindows.length; j++) {
            const fw = freeWindows[j];
            const s = j === wIdx ? cursor : fw.start;
            let e = fw.end;
            if (!w.isOverdue && dateStr === w.task.dueDate) e = Math.min(e, w.dueTimeMin);
            if (e - s >= minUsableBlock) mins += e - s;
          }
          return Math.min(mins, dailyBudgetLeft);
        };

        const hasMultipleItems = eligible.length > 1;
        let bestItem = null;
        let bestScore = -1;

        for (const w of eligible) {
          const cap = computeRemainingUsableCapacity(w, dayIdx, restOfTodayForItem(w));
          const slack = cap.totalMin - w.remainingMin;
          const usableDays = Math.max(1, cap.usableDays);
          const todayMins = minutesPerTaskToday.get(w.task.id) || 0;

          // If this task has comfortable slack across multiple days and already hit today's spaced pacing target,
          // let other days carry the rest (spaced repetition!) unless it's tight on slack.
          const dailyPacingTarget = Math.max(blockMin, Math.ceil(w.remainingMin / usableDays));
          const isLastUsableDay = usableDays <= 1;
          const isTightSlack = slack <= blockMin * 1.5;

          const typeWeight = { exam: 1.55, project: 1.25, quiz: 1.15, assignment: 1.0 }[w.task.type] || 1.0;
          const prioWeight = { high: 1.28, medium: 1.0, low: 0.85 }[w.task.priority] || 1.0;
          const diffWeight = 0.65 + 0.22 * w.difficulty + 0.13 * w.courseDifficulty;
          const missedBoost = w.rescheduledRemaining > 0 ? 1.25 : 1.0;
          const loadFactor = Math.min(1.8, 0.75 + w.remainingMin / 200);

          let score =
            (typeWeight * prioWeight * diffWeight * missedBoost * loadFactor) /
            Math.pow(w.isOverdue ? 0.25 : usableDays, 1.35);

          // EDF Slack Protection: strongly prioritize items that MUST be scheduled now or will miss deadline!
          if (isLastUsableDay) {
            score *= 6.0;
          } else if (isTightSlack) {
            score *= 3.0;
          }

          // Spaced multi-day distribution: gently defer extra blocks on the same day when comfortable slack exists
          if (!isLastUsableDay && !isTightSlack && todayMins >= dailyPacingTarget && usableDays >= 2) {
            score *= 0.25;
          }

          // Course-level cognitive interleaving
          const interleaveKey = w.task.courseId || w.task.id;
          if (interleaveKey === lastInterleaveKey && hasMultipleItems && !isLastUsableDay) {
            score *= 0.55;
          }

          if (score > bestScore) {
            bestScore = score;
            bestItem = w;
          }
        }

        if (!bestItem) break;

        // If every eligible item has plenty of slack AND has already exceeded its spaced pacing target today,
        // stop adding extra cram blocks on this day so preparation stays evenly spaced up to the exams!
        const bestCap = computeRemainingUsableCapacity(bestItem, dayIdx, restOfTodayForItem(bestItem));
        const bestTodayMins = minutesPerTaskToday.get(bestItem.task.id) || 0;
        const bestFutureSlack = bestCap.totalMin - restOfTodayForItem(bestItem) - bestItem.remainingMin;
        if (
          bestTodayMins >= blockMin &&
          bestCap.usableDays >= 3 &&
          bestFutureSlack >= blockMin * 2 &&
          bestTodayMins >= Math.ceil((bestItem.remainingMin + bestTodayMins) / bestCap.usableDays)
        ) {
          break;
        }

        let maxEnd = win.end;
        if (!bestItem.isOverdue && dateStr === bestItem.task.dueDate) {
          maxEnd = Math.min(maxEnd, bestItem.dueTimeMin);
        }

        const slotLen = Math.min(blockMin, bestItem.remainingMin, availableSlot, maxEnd - cursor);
        if (slotLen < 15) {
          cursor += 15;
          continue;
        }

        const isRescheduled = bestItem.rescheduledRemaining > 0;
        if (isRescheduled) bestItem.rescheduledRemaining -= 1;

        newSessions.push({
          id: generateId('sess'),
          courseId: bestItem.task.courseId || '',
          taskId: bestItem.task.id,
          title: bestItem.task.title,
          date: dateStr,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(cursor + slotLen),
          durationMinutes: slotLen,
          status: 'planned',
          autoGenerated: true,
          rescheduledFrom: isRescheduled ? bestItem.missedFrom : null,
          actualMinutes: 0,
          createdAt: new Date().toISOString(),
        });

        bestItem.remainingMin -= slotLen;
        dailyBudgetLeft -= slotLen;
        lastInterleaveKey = bestItem.task.courseId || bestItem.task.id;
        minutesPerTaskToday.set(bestItem.task.id, bestTodayMins + slotLen);
        cursor += slotLen + breakMin;
      }
    }
  }

  // 4. Report capacity shortfalls
  const warnings = workItems
    .filter((w) => w.remainingMin >= 15)
    .map((w) => ({
      taskId: w.task.id,
      courseId: w.task.courseId,
      title: w.task.title,
      dueDate: w.task.dueDate,
      shortfallMinutes: w.remainingMin,
    }));

  const totalPlannedMinutes = newSessions.reduce((s, x) => s + x.durationMinutes, 0);
  const rescheduledCount = newSessions.filter((s) => Boolean(s.rescheduledFrom)).length;
  const daysCovered = new Set(newSessions.map((s) => s.date)).size;

  return {
    updatedMissedSessions,
    newSessions,
    keptSessions,
    warnings,
    summary: {
      totalPlannedMinutes,
      sessionCount: newSessions.length,
      newlyMissedCount,
      rescheduledCount,
      daysCovered,
      warningCount: warnings.length,
    },
  };
}
