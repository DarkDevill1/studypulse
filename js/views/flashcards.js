/**
 * Flashcards View with SM-2 Spaced Repetition:
 * - Course & deck filtering
 * - Card CRUD modal with bidirectional (dir="auto") inputs
 * - Interactive Review Mode with 3D flip, next-interval preview,
 *   1-tap Undo last rating, Shuffle toggle, and keyboard shortcuts (Space/1-4/Z)
 */

import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { createFlashcardDefaults, isCardDue, parseBulkFlashcards, previewIntervals, reviewCard, summarizeDeckStats } from '../sm2.js';
import { escapeHtml, generateId, hexToRgba, toDateStr } from '../utils.js';

let activeReviewKeyHandler = null;

function detachReviewKeys() {
  if (activeReviewKeyHandler) {
    window.removeEventListener('keydown', activeReviewKeyHandler);
    activeReviewKeyHandler = null;
  }
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function openFlashcardModal(app, existing = null, prefill = null) {
  const { courses } = app.state;
  const isEdit = Boolean(existing);
  const seed = existing || prefill || {};

  const bodyHtml = `
    <form id="fc-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label for="fc-course">${escapeHtml(t('navCourses'))}</label>
          <select id="fc-course" name="courseId" class="select">
            <option value="">${escapeHtml(t('general'))}</option>
            ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${seed.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="fc-deck">${escapeHtml(t('deckName'))}</label>
          <input id="fc-deck" name="deckName" class="input" dir="auto" maxlength="60" placeholder="${escapeHtml(t('placeholderDeckName'))}" value="${escapeHtml(seed.deckName || '')}">
        </div>
      </div>

      <div class="field">
        <label for="fc-front">${escapeHtml(t('cardFront'))} *</label>
        <textarea id="fc-front" name="front" class="textarea" dir="auto" required style="min-height:86px">${escapeHtml(seed.front || '')}</textarea>
      </div>

      <div class="field">
        <label for="fc-back">${escapeHtml(t('cardBack'))} *</label>
        <textarea id="fc-back" name="back" class="textarea" dir="auto" required style="min-height:96px">${escapeHtml(seed.back || '')}</textarea>
      </div>

      <div class="field">
        <label for="fc-tags">${escapeHtml(t('tags'))}</label>
        <input id="fc-tags" name="tags" class="input" dir="auto" placeholder="${escapeHtml(t('placeholderCardTags'))}" value="${escapeHtml((seed.tags || []).join(', '))}">
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="fc-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: isEdit ? t('editCard') : t('addCard'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      modalEl.querySelector('#fc-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const front = String(fd.get('front') || '').trim();
        const back = String(fd.get('back') || '').trim();
        if (!front || !back) return;

        const tags = String(fd.get('tags') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const base = existing || {
          id: generateId('fc'),
          ...createFlashcardDefaults(),
          createdAt: new Date().toISOString(),
        };

        const item = {
          ...base,
          courseId: String(fd.get('courseId') || ''),
          deckName: String(fd.get('deckName') || '').trim() || t('general'),
          front,
          back,
          tags,
        };
        await app.actions.saveItem('flashcards', item);
        app.actions.closeModal({ force: true });
      });
    },
  });
}

export function openBulkCardsModal(app) {
  const { courses } = app.state;
  const bodyHtml = `
    <form id="fc-bulk-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label for="fcb-course">${escapeHtml(t('navCourses'))}</label>
          <select id="fcb-course" name="courseId" class="select">
            <option value="">${escapeHtml(t('general'))}</option>
            ${courses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="fcb-deck">${escapeHtml(t('deckName'))}</label>
          <input id="fcb-deck" name="deckName" class="input" dir="auto" maxlength="60" placeholder="${escapeHtml(t('placeholderDeckName'))}">
        </div>
      </div>
      <div class="field">
        <label for="fcb-lines">${escapeHtml(t('bulkAddHint'))}</label>
        <textarea id="fcb-lines" name="lines" class="textarea" dir="auto" required style="min-height:170px;font-family:var(--font-mono);font-size:0.86rem" placeholder="Big-O of Binary Search :: O(log n)&#10;Stack principle :: LIFO (Last In First Out)"></textarea>
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="fc-bulk-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: t('bulkAddTitle'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      modalEl.querySelector('#fc-bulk-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const pairs = parseBulkFlashcards(String(fd.get('lines') || ''));
        if (pairs.length === 0) {
          app.actions.toast(t('bulkEmptyError'), 'error');
          return;
        }
        const courseId = String(fd.get('courseId') || '');
        const deckName = String(fd.get('deckName') || '').trim() || t('general');
        const nowIso = new Date().toISOString();
        const todayStr = toDateStr();
        const cards = pairs.map((p) => ({
          id: generateId('fc'),
          courseId,
          deckName,
          front: p.front,
          back: p.back,
          tags: [],
          ...createFlashcardDefaults(todayStr),
          createdAt: nowIso,
        }));
        await app.actions.saveMany('flashcards', cards);
        app.actions.toast(t('bulkAddedToast', { n: cards.length }));
        app.actions.closeModal({ force: true });
      });
    },
  });
}

function renderReviewSession(container, app) {
  const session = app.state.ui.reviewSession;
  const todayStr = toDateStr();
  const courseMap = new Map(app.state.courses.map((c) => [c.id, c]));

  if (!session || session.queue.length === 0) {
    detachReviewKeys();
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${icon('sparkles', 28)}</div>
        <h3>${escapeHtml(t('reviewCompleteTitle'))}</h3>
        <p>${escapeHtml(t('reviewCompleteSub'))}</p>
        <div class="row-wrap">
          ${session?.undoStack?.length ? `<button class="btn btn-secondary" data-action="undo-review">${icon('refresh', 15)} ${escapeHtml(t('undoRating'))}</button>` : ''}
          <button class="btn btn-primary" data-action="exit-review">${escapeHtml(t('backToDecks'))}</button>
        </div>
      </div>
    `;
    container.querySelector('[data-action="exit-review"]').addEventListener('click', () => {
      app.state.ui.reviewSession = null;
      app.actions.render();
    });
    container.querySelector('[data-action="undo-review"]')?.addEventListener('click', async () => {
      const prev = session.undoStack.pop();
      if (!prev) return;
      await app.actions.saveItem('flashcards', prev.prevCard, { silentRender: true });
      session.queue = prev.queue;
      session.done = prev.done;
      session.flipped = true;
      renderReviewSession(container, app);
    });
    return;
  }

  const cardId = session.queue[0];
  const card = app.state.flashcards.find((c) => c.id === cardId);
  if (!card) {
    session.queue.shift();
    renderReviewSession(container, app);
    return;
  }

  const course = courseMap.get(card.courseId);
  const intervals = previewIntervals(card, todayStr);
  const pct = session.total > 0 ? Math.round((session.done / session.total) * 100) : 0;
  const canUndo = Array.isArray(session.undoStack) && session.undoStack.length > 0;

  container.innerHTML = `
    <div class="section-header">
      <div class="row-wrap">
        <button class="btn btn-sm btn-secondary" data-action="exit-review">${escapeHtml(t('backToDecks'))}</button>
        ${canUndo ? `<button class="btn btn-sm btn-ghost" data-action="undo-review">${icon('refresh', 14)} ${escapeHtml(t('undoRating'))}</button>` : ''}
      </div>
      <div style="font-weight:700;font-size:0.88rem">${session.done} / ${session.total} (${escapeHtml(t('cardsRemaining', { n: session.queue.length }))})</div>
    </div>

    <div class="progress-track" style="margin-bottom:16px">
      <div class="progress-fill" style="width:${Math.min(100, pct)}%"></div>
    </div>

    <div class="flashcard-stage">
      <div class="flashcard-flipper ${session.flipped ? 'is-flipped' : ''}" id="fc-flipper" tabindex="0" role="button" aria-label="${escapeHtml(t('showAnswer'))}">
        <div class="flashcard-face flashcard-front">
          <span class="flashcard-face-label">
            ${course ? `${escapeHtml(course.code)} · ` : ''}${escapeHtml(card.deckName || t('general'))}
          </span>
          <div class="flashcard-text" dir="auto">${escapeHtml(card.front)}</div>
        </div>
        <div class="flashcard-face flashcard-back">
          <span class="flashcard-face-label">${escapeHtml(t('showAnswer'))}</span>
          <div class="flashcard-text" dir="auto">${escapeHtml(card.back)}</div>
        </div>
      </div>
    </div>

    <div style="text-align:center;margin-top:14px">
      ${
        !session.flipped
          ? `<button class="btn btn-lg btn-primary" data-action="flip-card">${escapeHtml(t('showAnswer'))}</button>`
          : `<div class="rating-grid">
              <button class="rate-btn rate-again" data-rate="0">${escapeHtml(t('rateAgain'))}<span>${escapeHtml(t('daysShort', { n: intervals.again }))}</span></button>
              <button class="rate-btn rate-hard" data-rate="3">${escapeHtml(t('rateHard'))}<span>${escapeHtml(t('daysShort', { n: intervals.hard }))}</span></button>
              <button class="rate-btn rate-good" data-rate="4">${escapeHtml(t('rateGood'))}<span>${escapeHtml(t('daysShort', { n: intervals.good }))}</span></button>
              <button class="rate-btn rate-easy" data-rate="5">${escapeHtml(t('rateEasy'))}<span>${escapeHtml(t('daysShort', { n: intervals.easy }))}</span></button>
            </div>`
      }
      <p style="font-size:0.78rem;color:var(--text-muted);margin-top:10px">${escapeHtml(t('flipHint'))}</p>
    </div>
  `;

  const flip = () => {
    session.flipped = !session.flipped;
    renderReviewSession(container, app);
  };

  const undo = async () => {
    if (!session.undoStack?.length) return;
    const prev = session.undoStack.pop();
    await app.actions.saveItem('flashcards', prev.prevCard, { silentRender: true });
    session.queue = prev.queue;
    session.done = prev.done;
    session.flipped = true;
    renderReviewSession(container, app);
  };

  const rate = async (quality) => {
    if (!Array.isArray(session.undoStack)) session.undoStack = [];
    session.undoStack.push({
      prevCard: { ...card },
      queue: [...session.queue],
      done: session.done,
    });
    if (session.undoStack.length > 20) session.undoStack.shift();

    const updated = reviewCard(card, quality, todayStr);
    await app.actions.saveItem('flashcards', updated, { silentRender: true });
    session.queue.shift();
    if (quality === 0) {
      const insertAt = Math.min(2, session.queue.length);
      session.queue.splice(insertAt, 0, updated.id);
    } else {
      session.done += 1;
    }
    session.flipped = false;
    renderReviewSession(container, app);
  };

  container.querySelector('#fc-flipper')?.addEventListener('click', flip);
  container.querySelector('[data-action="flip-card"]')?.addEventListener('click', flip);
  container.querySelector('[data-action="undo-review"]')?.addEventListener('click', undo);
  container.querySelector('[data-action="exit-review"]')?.addEventListener('click', () => {
    detachReviewKeys();
    app.state.ui.reviewSession = null;
    app.actions.render();
  });
  container.querySelectorAll('[data-rate]').forEach((b) => {
    b.addEventListener('click', () => rate(Number(b.dataset.rate)));
  });

  detachReviewKeys();
  activeReviewKeyHandler = (e) => {
    if (e.target.closest('input, textarea, select')) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      flip();
    } else if (e.key.toLowerCase() === 'z' && canUndo) {
      e.preventDefault();
      undo();
    } else if (session.flipped) {
      if (e.key === '1') rate(0);
      else if (e.key === '2') rate(3);
      else if (e.key === '3') rate(4);
      else if (e.key === '4') rate(5);
    }
  };
  window.addEventListener('keydown', activeReviewKeyHandler);
}

export function renderFlashcardsView(container, app) {
  if (app.state.ui.reviewSession) {
    renderReviewSession(container, app);
    return;
  }
  detachReviewKeys();

  const { courses, flashcards, ui } = app.state;
  const todayStr = toDateStr();
  const filterCourse = ui.fcFilterCourse || '';
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const filtered = flashcards.filter((c) => (!filterCourse ? true : c.courseId === filterCourse));
  const stats = summarizeDeckStats(filtered, todayStr);
  const dueCards = filtered.filter((c) => isCardDue(c, todayStr));

  const decks = new Map();
  for (const card of filtered) {
    const key = `${card.courseId || ''}::${card.deckName || t('general')}`;
    if (!decks.has(key)) {
      decks.set(key, {
        courseId: card.courseId || '',
        deckName: card.deckName || t('general'),
        cards: [],
      });
    }
    decks.get(key).cards.push(card);
  }

  const startReview = (cardsList, { shuffle = false } = {}) => {
    if (!cardsList.length) return;
    const ordered = shuffle ? shuffleArray(cardsList) : cardsList;
    app.state.ui.reviewSession = {
      queue: ordered.map((c) => c.id),
      total: ordered.length,
      done: 0,
      flipped: false,
      undoStack: [],
    };
    app.actions.render();
  };

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('flashcardsTitle'))}</h2>
      <div class="row-wrap">
        ${dueCards.length > 0 ? `<button class="btn btn-primary" data-action="review-due">${icon('play', 15)} ${escapeHtml(t('reviewDueBtn', { n: dueCards.length }))}</button>` : ''}
        ${filtered.length > 1 ? `<button class="btn btn-secondary" data-action="review-shuffle">${icon('refresh', 15)} ${escapeHtml(t('shuffleBtn'))}</button>` : ''}
        <button class="btn btn-secondary" data-action="bulk-add-cards">${icon('layers', 15)} ${escapeHtml(t('bulkAddCards'))}</button>
        <button class="btn ${dueCards.length > 0 ? 'btn-secondary' : 'btn-primary'}" data-action="add-card">${icon('plus', 16)} ${escapeHtml(t('addCard'))}</button>
      </div>
    </div>

    <div class="filter-bar">
      <select class="select" style="width:auto;min-height:36px;padding:4px 10px;font-size:0.86rem" data-fc-course aria-label="${escapeHtml(t('allCourses'))}">
        <option value="">${escapeHtml(t('allCourses'))}</option>
        ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${filterCourse === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
      </select>
      <span class="badge badge-primary">${escapeHtml(t('cardsDueCount', { n: stats.due }))}</span>
      <span class="badge badge-neutral">${escapeHtml(t('masteryNew'))}: ${stats.new}</span>
      <span class="badge badge-warning">${escapeHtml(t('masteryLearning'))}: ${stats.learning}</span>
      <span class="badge badge-success">${escapeHtml(t('masteryMastered'))}: ${stats.mastered}</span>
    </div>

    ${
      filtered.length === 0
        ? `<div class="empty-state">
            <div class="empty-icon">${icon('cards', 26)}</div>
            <h3>${escapeHtml(t('noCardsYet'))}</h3>
            <button class="btn btn-primary" data-action="add-card">${icon('plus', 16)} ${escapeHtml(t('addCard'))}</button>
          </div>`
        : `<div class="grid-2" style="margin-bottom:16px">
            ${[...decks.values()]
              .map((deck, idx) => {
                const c = courseMap.get(deck.courseId);
                const color = c?.color || '#4F46E5';
                const dStats = summarizeDeckStats(deck.cards, todayStr);
                return `
                  <article class="card course-card" style="--course-color:${escapeHtml(color)}">
                    <div class="row-between">
                      <div>
                        ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>` : ''}
                        <h3 style="margin:6px 0 2px;font-size:1.02rem" dir="auto">${escapeHtml(deck.deckName)}</h3>
                      </div>
                      <span class="badge ${dStats.due > 0 ? 'badge-primary' : 'badge-success'}">${escapeHtml(t('cardsDueCount', { n: dStats.due }))}</span>
                    </div>
                    <div style="font-size:0.8rem;color:var(--text-muted);margin:6px 0 12px">
                      ${escapeHtml(t('cardsTotalCount', { n: dStats.total }))} · ${escapeHtml(t('masteryMastered'))}: ${dStats.mastered}
                    </div>
                    <div class="row-wrap">
                      ${dStats.due > 0 ? `<button class="btn btn-sm btn-primary" data-review-deck-due="${idx}">${icon('play', 14)} ${escapeHtml(t('reviewDueBtn', { n: dStats.due }))}</button>` : ''}
                      <button class="btn btn-sm btn-secondary" data-review-deck-all="${idx}">${escapeHtml(t('reviewAllBtn'))}</button>
                    </div>
                  </article>`;
              })
              .join('')}
          </div>

          <section class="card stack-sm">
            <strong style="font-size:0.9rem">${escapeHtml(t('cardsTotalCount', { n: filtered.length }))}</strong>
            ${filtered
              .map((card) => {
                const c = courseMap.get(card.courseId);
                const color = c?.color || '#4F46E5';
                const due = isCardDue(card, todayStr);
                return `
                  <div class="session-row" style="--course-color:${escapeHtml(color)}">
                    <div class="session-info">
                      <div class="session-title" dir="auto">${escapeHtml(card.front)}</div>
                      <div class="session-sub" dir="auto">
                        <span>${escapeHtml(card.back.slice(0, 90))}${card.back.length > 90 ? '…' : ''}</span>
                      </div>
                      <div class="session-sub" style="margin-top:4px">
                        ${c ? `<span class="badge badge-neutral">${escapeHtml(c.code)}</span>` : ''}
                        <span class="badge ${due ? 'badge-primary' : 'badge-success'}">${due ? escapeHtml(t('today')) : escapeHtml(card.nextReviewDate)}</span>
                        <span>${escapeHtml(t('easeShort', { n: Number(card.easeFactor || 2.5).toFixed(2) }))}</span>
                      </div>
                    </div>
                    <div class="row-wrap" style="gap:2px">
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('edit'))}: ${escapeHtml(card.front.slice(0, 30))}" data-edit-card="${escapeHtml(card.id)}">${icon('edit', 15)}</button>
                      <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}: ${escapeHtml(card.front.slice(0, 30))}" data-delete-card="${escapeHtml(card.id)}">${icon('trash', 15)}</button>
                    </div>
                  </div>`;
              })
              .join('')}
          </section>`
    }
  `;

  const deckList = [...decks.values()];
  container.querySelectorAll('[data-action="add-card"]').forEach((b) => b.addEventListener('click', () => openFlashcardModal(app)));
  container.querySelector('[data-action="bulk-add-cards"]')?.addEventListener('click', () => openBulkCardsModal(app));
  container.querySelector('[data-action="review-due"]')?.addEventListener('click', () => startReview(dueCards));
  container.querySelector('[data-action="review-shuffle"]')?.addEventListener('click', () => startReview(dueCards.length ? dueCards : filtered, { shuffle: true }));
  container.querySelector('[data-fc-course]')?.addEventListener('change', (e) => {
    app.state.ui.fcFilterCourse = e.target.value;
    app.actions.render();
  });
  container.querySelectorAll('[data-review-deck-due]').forEach((b) => {
    b.addEventListener('click', () => {
      const deck = deckList[Number(b.dataset.reviewDeckDue)];
      if (deck) startReview(deck.cards.filter((c) => isCardDue(c, todayStr)));
    });
  });
  container.querySelectorAll('[data-review-deck-all]').forEach((b) => {
    b.addEventListener('click', () => {
      const deck = deckList[Number(b.dataset.reviewDeckAll)];
      if (deck) startReview(deck.cards);
    });
  });
  container.querySelectorAll('[data-edit-card]').forEach((b) => {
    b.addEventListener('click', () => {
      const card = flashcards.find((c) => c.id === b.dataset.editCard);
      if (card) openFlashcardModal(app, card);
    });
  });
  container.querySelectorAll('[data-delete-card]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteItem('flashcards', b.dataset.deleteCard);
    });
  });
}
