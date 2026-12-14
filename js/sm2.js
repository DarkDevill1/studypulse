/**
 * SM-2 Spaced Repetition Engine for Flashcards.
 * Quality scale:
 *   0 = Again (lapse, reset repetitions, re-queue in session)
 *   3 = Hard  (slight growth, ease penalty)
 *   4 = Good  (standard SM-2)
 *   5 = Easy  (boosted growth, ease bonus)
 */

import { addDays, toDateStr } from './utils.js';

export const MIN_EASE = 1.3;
export const DEFAULT_EASE = 2.5;

export function createFlashcardDefaults(todayStr = toDateStr()) {
  return {
    easeFactor: DEFAULT_EASE,
    interval: 0,
    repetitions: 0,
    lapses: 0,
    nextReviewDate: todayStr,
    lastReviewedAt: null,
  };
}

/**
 * Pure SM-2 review computation. Returns updated scheduling fields.
 */
export function reviewCard(card, quality, todayStr = toDateStr()) {
  let ef = Number(card.easeFactor) || DEFAULT_EASE;
  let interval = Math.max(0, Number(card.interval) || 0);
  let reps = Math.max(0, Number(card.repetitions) || 0);
  let lapses = Math.max(0, Number(card.lapses) || 0);

  if (quality === 0) {
    // Again: lapse
    reps = 0;
    interval = 1;
    lapses += 1;
    ef = Math.max(MIN_EASE, ef - 0.2);
  } else if (quality === 3) {
    // Hard
    if (reps === 0) {
      interval = 1;
      reps = 1;
    } else if (reps === 1) {
      interval = 3;
      reps = 2;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * 1.2));
      reps += 1;
    }
    ef = Math.max(MIN_EASE, ef - 0.15);
  } else if (quality === 4) {
    // Good
    if (reps === 0) {
      interval = 1;
    } else if (reps === 1) {
      interval = 6;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * ef));
    }
    reps += 1;
    // Standard SM-2 ease adjustment for q=4 is 0
  } else if (quality === 5) {
    // Easy
    if (reps === 0) {
      interval = 4;
    } else if (reps === 1) {
      interval = 8;
    } else {
      interval = Math.max(interval + 2, Math.round(interval * ef * 1.3));
    }
    reps += 1;
    ef = Math.max(MIN_EASE, ef + 0.15);
  } else {
    throw new Error(`Unsupported SM-2 quality rating: ${quality}`);
  }

  ef = Math.round(ef * 100) / 100;
  const nextReviewDate = addDays(todayStr, interval);

  return {
    ...card,
    easeFactor: ef,
    interval,
    repetitions: reps,
    lapses,
    nextReviewDate,
    lastReviewedAt: new Date().toISOString(),
  };
}

/**
 * Preview next interval in days for each rating button.
 */
export function previewIntervals(card, todayStr = toDateStr()) {
  return {
    again: reviewCard(card, 0, todayStr).interval,
    hard: reviewCard(card, 3, todayStr).interval,
    good: reviewCard(card, 4, todayStr).interval,
    easy: reviewCard(card, 5, todayStr).interval,
  };
}

export function isCardDue(card, todayStr = toDateStr()) {
  if (!card.nextReviewDate) return true;
  return card.nextReviewDate <= todayStr;
}

export function getCardMaturity(card) {
  const reps = Number(card.repetitions) || 0;
  const interval = Number(card.interval) || 0;
  if (reps === 0 && !card.lastReviewedAt) return 'new';
  if (interval >= 21) return 'mastered';
  return 'learning';
}

export function summarizeDeckStats(cards, todayStr = toDateStr()) {
  let due = 0;
  let newCount = 0;
  let learning = 0;
  let mastered = 0;

  for (const c of cards) {
    if (isCardDue(c, todayStr)) due += 1;
    const m = getCardMaturity(c);
    if (m === 'new') newCount += 1;
    else if (m === 'mastered') mastered += 1;
    else learning += 1;
  }

  return { total: cards.length, due, new: newCount, learning, mastered };
}

/**
 * Parse bulk-entered flashcards separated by `::` or Tab (one card per line).
 * Pure helper for quick deck creation from lecture notes.
 */
export function parseBulkFlashcards(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const parsed = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let sepIdx = trimmed.indexOf('::');
    let sepLen = 2;
    if (sepIdx === -1) {
      sepIdx = trimmed.indexOf('\t');
      sepLen = 1;
    }
    if (sepIdx <= 0) continue;
    const front = trimmed.slice(0, sepIdx).trim();
    const back = trimmed.slice(sepIdx + sepLen).trim();
    if (front && back) {
      parsed.push({ front, back });
    }
  }
  return parsed;
}
