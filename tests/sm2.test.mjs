import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlashcardDefaults, isCardDue, parseBulkFlashcards, previewIntervals, reviewCard, summarizeDeckStats } from '../js/sm2.js';

test('SM-2 progresses intervals properly on Good ratings', () => {
  const today = '2026-05-10';
  let card = { id: 'c1', ...createFlashcardDefaults(today) };

  card = reviewCard(card, 4, today); // Rep 1 -> 1 day
  assert.equal(card.interval, 1);
  assert.equal(card.repetitions, 1);
  assert.equal(card.nextReviewDate, '2026-05-11');

  card = reviewCard(card, 4, '2026-05-11'); // Rep 2 -> 6 days
  assert.equal(card.interval, 6);
  assert.equal(card.repetitions, 2);
  assert.equal(card.nextReviewDate, '2026-05-17');

  card = reviewCard(card, 4, '2026-05-17'); // Rep 3 -> round(6 * 2.5) = 15 days
  assert.equal(card.interval, 15);
  assert.equal(card.repetitions, 3);
  assert.equal(card.nextReviewDate, '2026-06-01');
});

test('SM-2 resets repetitions on Again and keeps easeFactor >= 1.3', () => {
  let card = { id: 'c2', easeFactor: 1.4, interval: 10, repetitions: 3, lapses: 0, nextReviewDate: '2026-05-10' };
  card = reviewCard(card, 0, '2026-05-10');
  assert.equal(card.repetitions, 0);
  assert.equal(card.interval, 1);
  assert.equal(card.lapses, 1);
  assert.ok(card.easeFactor >= 1.3);
});

test('previewIntervals and summarizeDeckStats behave accurately', () => {
  const c1 = { id: '1', easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewDate: '2026-05-10', lastReviewedAt: null };
  const c2 = { id: '2', easeFactor: 2.6, interval: 25, repetitions: 4, nextReviewDate: '2026-05-25', lastReviewedAt: '2026-05-01' };

  const prev = previewIntervals(c1, '2026-05-10');
  assert.equal(prev.again, 1);
  assert.equal(prev.good, 1);
  assert.equal(prev.easy, 4);

  assert.equal(isCardDue(c1, '2026-05-10'), true);
  assert.equal(isCardDue(c2, '2026-05-10'), false);

  const stats = summarizeDeckStats([c1, c2], '2026-05-10');
  assert.deepEqual(stats, { total: 2, due: 1, new: 1, learning: 0, mastered: 1 });
});

test('EDG-03: parseBulkFlashcards parses :: and Tab-separated lines and skips blanks/malformed', () => {
  const raw = 'AVL Height :: O(log n)\n\nBFS\tShortest path unweighted\nMalformedLineWithoutSeparator\n::MissingFront\nArabic :: تعريف بالعربية';
  const res = parseBulkFlashcards(raw);
  assert.deepEqual(res, [
    { front: 'AVL Height', back: 'O(log n)' },
    { front: 'BFS', back: 'Shortest path unweighted' },
    { front: 'Arabic', back: 'تعريف بالعربية' },
  ]);
});
