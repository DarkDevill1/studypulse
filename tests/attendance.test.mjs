import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCourseAttendance, computeOverallAttendance } from '../js/attendance.js';

test('computeCourseAttendance calculates safe-to-miss allowance accurately', () => {
  const course = { id: 'c1', targetAttendance: 75 };
  // 9 present, 1 absent -> 9/10 = 90%. Can miss 2 more: 9/12 = 75% (safe), 9/13 = 69.2% (unsafe)
  const records = [
    ...Array.from({ length: 9 }, () => ({ courseId: 'c1', status: 'present' })),
    { courseId: 'c1', status: 'absent' },
    { courseId: 'c1', status: 'excused' }, // excused should not penalize
  ];
  const stat = computeCourseAttendance(course, records);
  assert.equal(stat.percent, 90);
  assert.equal(stat.status, 'safe');
  assert.equal(stat.canMiss, 2);
  assert.equal(stat.needToAttend, 0);
});

test('computeCourseAttendance calculates recovery classes needed when below target', () => {
  const course = { id: 'c1', targetAttendance: 75 };
  // 2 present, 2 absent -> 50%. Need y consecutive: (2+y)/(4+y) >= 0.75 => 2+y >= 3+0.75y => 0.25y >= 1 => y=4
  const records = [
    { courseId: 'c1', status: 'present' },
    { courseId: 'c1', status: 'late' },
    { courseId: 'c1', status: 'absent' },
    { courseId: 'c1', status: 'absent' },
  ];
  const stat = computeCourseAttendance(course, records);
  assert.equal(stat.percent, 50);
  assert.equal(stat.status, 'danger');
  assert.equal(stat.canMiss, 0);
  assert.equal(stat.needToAttend, 4);

  const overall = computeOverallAttendance([course], records);
  assert.equal(overall.atRiskCount, 1);
  assert.equal(overall.overallPercent, 50);
});
