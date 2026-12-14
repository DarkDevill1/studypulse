import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGpa, GRADING_SCALE_PRESETS, percentToScaleRow } from '../js/gpa.js';

test('calculateGpa computes accurate semester and cumulative GPA on 4.0 scale', () => {
  const courses = [
    { id: 'c1', code: 'CS1', name: 'DSA', credits: 4, currentGrade: 'A' },     // 4.0 * 4 = 16
    { id: 'c2', code: 'M1', name: 'Calc', credits: 3, currentGrade: 'B' },     // 3.0 * 3 = 9
    { id: 'c3', code: 'E1', name: 'Logic', credits: 3, currentGrade: '88' },   // 88% -> B+ (3.3) * 3 = 9.9
  ];
  // Semester: 34.9 / 10 = 3.49
  // Prior: 3.5 * 20 = 70 -> Cumulative: 104.9 / 30 = 3.50
  const res = calculateGpa({
    courses,
    scale: GRADING_SCALE_PRESETS.scale4_plus_minus.rows,
    priorGpa: { gpa: 3.5, credits: 20 },
  });

  assert.equal(res.semesterCredits, 10);
  assert.equal(res.semesterGpa, 3.49);
  assert.equal(res.totalCredits, 30);
  assert.equal(res.cumulativeGpa, 3.5);
});

test('calculateGpa supports editable 5.0 scale and What-If overrides', () => {
  const courses = [
    { id: 'c1', code: 'CS1', name: 'DSA', credits: 3, currentGrade: 'B' },
    { id: 'c2', code: 'CS2', name: 'OS', credits: 3, currentGrade: 'A+' },
  ];
  const base = calculateGpa({
    courses,
    scale: GRADING_SCALE_PRESETS.scale5_gulf.rows,
  });
  assert.equal(base.semesterGpa, 4.5); // (4.0*3 + 5.0*3)/6

  const whatIf = calculateGpa({
    courses,
    scale: GRADING_SCALE_PRESETS.scale5_gulf.rows,
    overrides: { c1: 'A+' },
  });
  assert.equal(whatIf.semesterGpa, 5.0);
});

test('percentToScaleRow maps edge percentages cleanly', () => {
  const scale = GRADING_SCALE_PRESETS.scale4_plus_minus.rows;
  assert.equal(percentToScaleRow(97, scale).letter, 'A+');
  assert.equal(percentToScaleRow(55, scale).letter, 'F');
});
