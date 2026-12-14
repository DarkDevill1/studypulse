import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSemester } from '../js/sample-data.js';
import { searchAllEntities } from '../js/views/search.js';
import { computeStudyStreak } from '../js/charts.js';
import { computeCourseTaskPercentage } from '../js/gpa.js';
import { DEFAULT_AVAILABILITY, generateStudyPlan } from '../js/planner.js';
import { setLang } from '../js/i18n.js';
import { addDays } from '../js/utils.js';

test('TST-02: buildSampleSemester produces valid EN and AR datasets with intact course foreign keys', () => {
  for (const lang of ['en', 'ar']) {
    const sample = buildSampleSemester(lang, '2026-05-10');
    const courseIds = new Set(sample.courses.map((c) => c.id));
    assert.equal(sample.courses.length, 4);
    assert.ok(sample.timetable.length >= 8);
    assert.ok(sample.tasks.length >= 4);
    assert.ok(sample.studySessions.length >= 5);
    assert.ok(sample.flashcards.length >= 4);
    assert.ok(sample.notes.length >= 2);
    assert.ok(sample.attendance.length >= 8);

    for (const store of ['timetable', 'tasks', 'studySessions', 'flashcards', 'notes', 'attendance', 'focusLogs']) {
      for (const item of sample[store]) {
        if (item.courseId) {
          assert.ok(courseIds.has(item.courseId), `${lang} sample ${store} has broken courseId ${item.courseId}`);
        }
      }
    }
  }
});

test('TST-02: searchAllEntities finds English and Arabic entities across all stores', () => {
  setLang('en');
  const enSample = buildSampleSemester('en', '2026-05-10');
  const hitsEn = searchAllEntities(enSample, 'CS201');
  assert.ok(hitsEn.length >= 4, 'Should match course, timetable, task, notes, flashcards for CS201');

  setLang('ar');
  const arSample = buildSampleSemester('ar', '2026-05-10');
  const hitsAr = searchAllEntities(arSample, 'الخوارزميات');
  assert.ok(hitsAr.length >= 2, 'Should match Arabic course & flashcards');
  setLang('en');
});

test('TST-02: computeStudyStreak handles consecutive days and breaks accurately', () => {
  const streak = computeStudyStreak({
    todayStr: '2026-05-10',
    focusLogs: [
      { mode: 'pomodoro', actualMinutes: 25, startedAt: '2026-05-10T10:00:00' },
      { mode: 'pomodoro', actualMinutes: 30, startedAt: '2026-05-09T11:00:00' },
      { mode: 'short_break', actualMinutes: 5, startedAt: '2026-05-08T11:00:00' }, // break shouldn't count!
    ],
    studySessions: [
      { status: 'completed', date: '2026-05-08' }, // completed session counts!
      { status: 'completed', date: '2026-05-06' }, // gap on 05-07 breaks streak
    ],
  });
  assert.equal(streak, 3);
});

test('TST-02: computeCourseTaskPercentage computes weighted average from graded tasks', () => {
  const tasks = [
    { courseId: 'c1', weight: 30, score: 90, maxScore: 100 }, // 90% * 30
    { courseId: 'c1', weight: 10, score: 16, maxScore: 20 },  // 80% * 10
    { courseId: 'c1', weight: 60, score: null, maxScore: 100 }, // ungraded ignored
  ];
  // (90*30 + 80*10) / 40 = 3500 / 40 = 87.5%
  assert.equal(computeCourseTaskPercentage('c1', tasks), 87.5);
});

test('TST-02: heavy semester stress test (8 courses, 24 classes, 40 tasks) generates plan in < 80ms', () => {
  const courses = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, code: `C${i}`, difficulty: (i % 5) + 1 }));
  const timetable = Array.from({ length: 24 }, (_, i) => ({
    id: `tt${i}`,
    courseId: `c${i % 8}`,
    dayOfWeek: i % 5,
    startTime: `${String(8 + (i % 4) * 2).padStart(2, '0')}:00`,
    endTime: `${String(9 + (i % 4) * 2).padStart(2, '0')}:15`,
  }));
  const tasks = Array.from({ length: 40 }, (_, i) => ({
    id: `tk${i}`,
    courseId: `c${i % 8}`,
    title: `Task ${i}`,
    type: i % 4 === 0 ? 'exam' : 'assignment',
    dueDate: addDays('2026-05-10', 1 + (i % 35)),
    dueTime: '22:00',
    priority: i % 3 === 0 ? 'high' : 'medium',
    difficulty: (i % 5) + 1,
    estimatedHours: 2 + (i % 4),
    completedHours: 0,
    status: 'todo',
  }));

  const t0 = performance.now();
  const plan = generateStudyPlan({
    courses,
    tasks,
    timetable,
    existingSessions: [],
    availability: DEFAULT_AVAILABILITY,
    todayStr: '2026-05-10',
  });
  const elapsedMs = performance.now() - t0;

  assert.ok(plan.newSessions.length > 50, 'Should schedule many blocks across the semester');
  assert.ok(elapsedMs < 80, `Planner took too long: ${elapsedMs.toFixed(1)}ms`);
});
