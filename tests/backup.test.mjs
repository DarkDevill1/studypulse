import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupPayload } from '../js/db.js';

test('validateBackupPayload rejects invalid structures safely', () => {
  assert.equal(validateBackupPayload(null).valid, false);
  assert.equal(validateBackupPayload([]).valid, false);
  assert.equal(validateBackupPayload({ app: 'OtherApp', data: {} }).valid, false);
  assert.equal(validateBackupPayload({ app: 'StudyPulse', data: [] }).valid, false);
  assert.equal(validateBackupPayload({ app: 'StudyPulse', data: {} }).valid, false);
  assert.equal(validateBackupPayload({ app: 'StudyPulse', schemaVersion: 99, data: { courses: [] } }).valid, false);
  assert.equal(validateBackupPayload({ app: 'StudyPulse', data: { courses: 'not-array' } }).valid, false);
});

test('validateBackupPayload validates keys strictly, normalizes tags, and reports skipped items', () => {
  const payload = {
    app: 'StudyPulse',
    schemaVersion: 1,
    exportedAt: '2026-05-10T10:00:00.000Z',
    data: {
      courses: [
        { id: 'c1', code: 'CS101', credits: -2, difficulty: 99 },
        { code: 'MISSING_ID' },
        { id: {}, code: 'OBJ_KEY' },
        { id: '   ', code: 'BLANK_KEY' },
      ],
      notes: [
        { id: 'n1', title: 'Lecture 1', tags: 'midterm, graphs' },
        { id: 'n2', title: 'Lecture 2', tags: null },
      ],
      settings: [{ key: 'theme', value: 'dark' }],
    },
  };
  const res = validateBackupPayload(payload);
  assert.equal(res.valid, true);
  assert.equal(res.counts.courses, 1);
  assert.equal(res.skippedCount, 3);
  assert.equal(res.data.courses[0].credits, 0);
  assert.equal(res.data.courses[0].difficulty, 5);
  assert.deepEqual(res.data.notes[0].tags, ['midterm', 'graphs']);
  assert.deepEqual(res.data.notes[1].tags, []);
  assert.equal(res.counts.settings, 1);
  assert.equal(res.hasSettings, true);
});
