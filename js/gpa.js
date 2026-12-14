/**
 * GPA Calculator Engine with editable grading scales, presets,
 * semester & cumulative GPA, and What-If projection.
 */

import { roundTo } from './utils.js';

export const GRADING_SCALE_PRESETS = {
  scale4_plus_minus: {
    id: 'scale4_plus_minus',
    nameEn: '4.0 Scale (A+ to F)',
    nameAr: 'مقياس 4.0 (A+ إلى F)',
    maxPoints: 4.0,
    rows: [
      { letter: 'A+', minPercent: 97, points: 4.0 },
      { letter: 'A', minPercent: 93, points: 4.0 },
      { letter: 'A-', minPercent: 90, points: 3.7 },
      { letter: 'B+', minPercent: 87, points: 3.3 },
      { letter: 'B', minPercent: 83, points: 3.0 },
      { letter: 'B-', minPercent: 80, points: 2.7 },
      { letter: 'C+', minPercent: 77, points: 2.3 },
      { letter: 'C', minPercent: 73, points: 2.0 },
      { letter: 'C-', minPercent: 70, points: 1.7 },
      { letter: 'D+', minPercent: 67, points: 1.3 },
      { letter: 'D', minPercent: 60, points: 1.0 },
      { letter: 'F', minPercent: 0, points: 0.0 },
    ],
  },
  scale5_gulf: {
    id: 'scale5_gulf',
    nameEn: '5.0 Scale (Gulf / Saudi)',
    nameAr: 'مقياس 5.0 (الخليجي / السعودي)',
    maxPoints: 5.0,
    rows: [
      { letter: 'A+', minPercent: 95, points: 5.0 },
      { letter: 'A', minPercent: 90, points: 4.75 },
      { letter: 'B+', minPercent: 85, points: 4.5 },
      { letter: 'B', minPercent: 80, points: 4.0 },
      { letter: 'C+', minPercent: 75, points: 3.5 },
      { letter: 'C', minPercent: 70, points: 3.0 },
      { letter: 'D+', minPercent: 65, points: 2.5 },
      { letter: 'D', minPercent: 60, points: 2.0 },
      { letter: 'F', minPercent: 0, points: 1.0 },
    ],
  },
  scale4_simple: {
    id: 'scale4_simple',
    nameEn: '4.0 Simple (A / B / C / D / F)',
    nameAr: 'مقياس 4.0 مبسط (A / B / C / D / F)',
    maxPoints: 4.0,
    rows: [
      { letter: 'A', minPercent: 90, points: 4.0 },
      { letter: 'B', minPercent: 80, points: 3.0 },
      { letter: 'C', minPercent: 70, points: 2.0 },
      { letter: 'D', minPercent: 60, points: 1.0 },
      { letter: 'F', minPercent: 0, points: 0.0 },
    ],
  },
};

export function getDefaultGradingScale() {
  return GRADING_SCALE_PRESETS.scale4_plus_minus.rows.map((r) => ({ ...r }));
}

export function normalizeScale(scale) {
  if (!Array.isArray(scale) || scale.length === 0) return getDefaultGradingScale();
  return [...scale]
    .filter((r) => r && String(r.letter || '').trim())
    .map((r) => ({
      letter: String(r.letter).trim().toUpperCase(),
      minPercent: Math.max(0, Math.min(100, Number(r.minPercent) || 0)),
      points: Math.max(0, Number(r.points) || 0),
    }))
    .sort((a, b) => b.minPercent - a.minPercent || b.points - a.points);
}

export function getScaleMaxPoints(scale) {
  const norm = normalizeScale(scale);
  return norm.reduce((max, r) => Math.max(max, r.points), 4.0);
}

export function percentToScaleRow(percent, scale) {
  const norm = normalizeScale(scale);
  const p = Number(percent);
  if (Number.isNaN(p)) return null;
  for (const row of norm) {
    if (p >= row.minPercent) return row;
  }
  return norm[norm.length - 1] || null;
}

export function letterToScaleRow(letter, scale) {
  if (!letter) return null;
  const norm = normalizeScale(scale);
  const target = String(letter).trim().toUpperCase();
  return norm.find((r) => r.letter === target) || null;
}

/**
 * Optionally infer percentage grade for a course from its graded tasks (weight + score/maxScore).
 */
export function computeCourseTaskPercentage(courseId, tasks = []) {
  const graded = tasks.filter(
    (t) =>
      t.courseId === courseId &&
      t.score !== null &&
      t.score !== undefined &&
      t.score !== '' &&
      Number(t.maxScore) > 0
  );
  if (graded.length === 0) return null;

  let weightedSum = 0;
  let totalWeight = 0;
  for (const t of graded) {
    const w = Number(t.weight) > 0 ? Number(t.weight) : 1;
    const pct = (Number(t.score) / Number(t.maxScore)) * 100;
    weightedSum += pct * w;
    totalWeight += w;
  }
  return totalWeight > 0 ? roundTo(weightedSum / totalWeight, 1) : null;
}

/**
 * Compute Semester GPA and Cumulative GPA.
 * Each course can specify:
 *  - currentGrade: either a letter ("A-") or a numeric percentage string/number ("91")
 *  - overrides map (optional): { [courseId]: "A" } for What-If simulation
 */
export function calculateGpa({
  courses = [],
  tasks = [],
  scale = getDefaultGradingScale(),
  priorGpa = { gpa: 0, credits: 0 },
  overrides = {},
}) {
  const norm = normalizeScale(scale);
  const maxPoints = getScaleMaxPoints(norm);

  let semQualityPoints = 0;
  let semCredits = 0;
  const breakdown = [];

  for (const c of courses) {
    const credits = Math.max(0, Number(c.credits) || 0);
    const rawGrade = overrides[c.id] !== undefined ? overrides[c.id] : c.currentGrade;

    let resolvedRow = null;
    let source = 'none';
    let inferredPercent = null;

    if (rawGrade !== null && rawGrade !== undefined && String(rawGrade).trim() !== '') {
      const str = String(rawGrade).trim();
      const asNum = Number(str);
      if (!Number.isNaN(asNum) && /^\d+(\.\d+)?$/.test(str)) {
        resolvedRow = percentToScaleRow(asNum, norm);
        inferredPercent = asNum;
        source = 'percent';
      } else {
        resolvedRow = letterToScaleRow(str, norm);
        source = 'letter';
      }
    } else {
      const taskPct = computeCourseTaskPercentage(c.id, tasks);
      if (taskPct !== null) {
        resolvedRow = percentToScaleRow(taskPct, norm);
        inferredPercent = taskPct;
        source = 'tasks';
      }
    }

    if (resolvedRow && credits > 0) {
      semQualityPoints += resolvedRow.points * credits;
      semCredits += credits;
    }

    breakdown.push({
      courseId: c.id,
      code: c.code,
      name: c.name,
      credits,
      letter: resolvedRow ? resolvedRow.letter : null,
      points: resolvedRow ? resolvedRow.points : null,
      percent: inferredPercent,
      source,
    });
  }

  const semesterGpa = semCredits > 0 ? roundTo(semQualityPoints / semCredits, 2) : 0;

  const pCredits = Math.max(0, Number(priorGpa?.credits) || 0);
  const pGpa = Math.max(0, Math.min(maxPoints, Number(priorGpa?.gpa) || 0));
  const totalCredits = pCredits + semCredits;
  const cumulativeGpa =
    totalCredits > 0 ? roundTo((pGpa * pCredits + semQualityPoints) / totalCredits, 2) : 0;

  return {
    semesterGpa,
    semesterCredits: semCredits,
    cumulativeGpa,
    totalCredits,
    maxPoints,
    breakdown,
  };
}
