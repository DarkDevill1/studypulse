/**
 * Attendance Tracker Analytics Engine.
 * Computes attendance percentage, health status, safe-to-miss allowance,
 * and consecutive classes needed to reach target attendance.
 */

import { roundTo } from './utils.js';

/**
 * Statuses:
 * - present: counted attended & counted in total
 * - late: counted attended (as 1.0 or configurable; university default counts as attended with late note) & counted in total
 * - absent: not attended, counted in total
 * - excused: excluded from penalty (neither penalizes nor inflates denominator)
 */
export function computeCourseAttendance(course, records = []) {
  const target = Math.max(1, Math.min(100, Number(course?.targetAttendance) || 75));
  const targetRatio = target / 100;

  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const r of records) {
    if (r.courseId !== course.id) continue;
    if (r.status === 'present') present += 1;
    else if (r.status === 'late') late += 1;
    else if (r.status === 'absent') absent += 1;
    else if (r.status === 'excused') excused += 1;
  }

  const attended = present + late;
  const countedTotal = attended + absent;
  const percent = countedTotal > 0 ? roundTo((attended / countedTotal) * 100, 1) : 100;

  let status = 'safe';
  if (countedTotal === 0) {
    status = 'none';
  } else if (percent < target) {
    status = 'danger';
  } else if (percent < target + 5) {
    status = 'warning';
  }

  // How many consecutive absences can the student take while staying >= target?
  // attended / (countedTotal + x) >= targetRatio  =>  x <= attended / targetRatio - countedTotal
  let canMiss = 0;
  let needToAttend = 0;

  if (countedTotal > 0) {
    if (attended / countedTotal >= targetRatio) {
      canMiss = Math.max(0, Math.floor(attended / targetRatio - countedTotal + 1e-9));
    } else if (targetRatio < 1) {
      // (attended + y) / (countedTotal + y) >= targetRatio
      // y >= (targetRatio * countedTotal - attended) / (1 - targetRatio)
      needToAttend = Math.max(
        1,
        Math.ceil((targetRatio * countedTotal - attended) / (1 - targetRatio) - 1e-9)
      );
    } else {
      needToAttend = Infinity;
    }
  }

  return {
    courseId: course.id,
    target,
    present,
    late,
    absent,
    excused,
    attended,
    countedTotal,
    totalLogged: countedTotal + excused,
    percent,
    status,
    canMiss,
    needToAttend,
  };
}

export function computeOverallAttendance(courses = [], records = []) {
  let totalAttended = 0;
  let totalCounted = 0;
  let atRiskCount = 0;

  const perCourse = courses.map((course) => {
    const stat = computeCourseAttendance(course, records);
    totalAttended += stat.attended;
    totalCounted += stat.countedTotal;
    if (stat.status === 'danger') atRiskCount += 1;
    return stat;
  });

  const overallPercent = totalCounted > 0 ? roundTo((totalAttended / totalCounted) * 100, 1) : 100;
  return { overallPercent, totalAttended, totalCounted, atRiskCount, perCourse };
}
