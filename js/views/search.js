/**
 * Global Instant Offline Search Modal across Courses, Tasks/Exams,
 * Notes, Flashcards, and Timetable Classes.
 */

import { t, getDayName } from '../i18n.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../utils.js';

export function searchAllEntities(state, rawQuery) {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return [];
  const results = [];
  const courseMap = new Map(state.courses.map((c) => [c.id, c]));

  for (const c of state.courses) {
    if (`${c.code} ${c.name} ${c.instructor || ''} ${c.room || ''}`.toLowerCase().includes(q)) {
      results.push({
        type: 'course',
        icon: 'book',
        badge: t('navCourses'),
        title: `${c.code} — ${c.name}`,
        sub: [c.instructor, c.room].filter(Boolean).join(' · '),
        route: 'tools',
        subtab: 'courses',
      });
    }
  }

  for (const tk of state.tasks) {
    const c = courseMap.get(tk.courseId);
    if (`${tk.title} ${tk.notes || ''} ${tk.type} ${c?.code || ''}`.toLowerCase().includes(q)) {
      results.push({
        type: 'task',
        icon: 'checkSquare',
        badge: t('navTasks'),
        title: tk.title,
        sub: `${c ? c.code + ' · ' : ''}${tk.dueDate || ''}`,
        route: 'schedule',
        subtab: 'tasks',
      });
    }
  }

  for (const nt of state.notes) {
    const c = courseMap.get(nt.courseId);
    if (`${nt.title} ${nt.content || ''} ${(nt.tags || []).join(' ')} ${c?.code || ''}`.toLowerCase().includes(q)) {
      results.push({
        type: 'note',
        icon: 'fileText',
        badge: t('navNotes'),
        title: nt.title,
        sub: `${c ? c.code + ' · ' : ''}${(nt.content || '').slice(0, 60)}`,
        route: 'tools',
        subtab: 'notes',
      });
    }
  }

  for (const fc of state.flashcards) {
    const c = courseMap.get(fc.courseId);
    if (`${fc.front} ${fc.back} ${fc.deckName || ''} ${(fc.tags || []).join(' ')}`.toLowerCase().includes(q)) {
      results.push({
        type: 'flashcard',
        icon: 'cards',
        badge: t('navFlashcards'),
        title: fc.front,
        sub: `${fc.deckName || ''}${c ? ' · ' + c.code : ''}`,
        route: 'tools',
        subtab: 'flashcards',
      });
    }
  }

  for (const tt of state.timetable) {
    const c = courseMap.get(tt.courseId);
    const hay = `${c?.code || ''} ${c?.name || ''} ${tt.room || ''} ${getDayName(tt.dayOfWeek)}`.toLowerCase();
    if (hay.includes(q)) {
      results.push({
        type: 'timetable',
        icon: 'calendar',
        badge: t('navTimetable'),
        title: c ? `${c.code} — ${c.name}` : t('general'),
        sub: `${getDayName(tt.dayOfWeek)} ${tt.startTime}–${tt.endTime}`,
        route: 'schedule',
        subtab: 'timetable',
      });
    }
  }

  return results.slice(0, 25);
}

export function openSearchModal(app) {
  const bodyHtml = `
    <div class="field">
      <input id="global-search-input" type="search" class="input" placeholder="${escapeHtml(t('searchPlaceholder'))}" autocomplete="off">
    </div>
    <div id="global-search-results" class="search-results">
      <p style="font-size:0.84rem;color:var(--text-muted);text-align:center;margin:16px 0">${escapeHtml(t('searchHint'))}</p>
    </div>
  `;

  app.actions.openModal({
    title: t('searchTitle'),
    bodyHtml,
    footerHtml: `<button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('close'))}</button>`,
    onMount(modalEl) {
      const input = modalEl.querySelector('#global-search-input');
      const list = modalEl.querySelector('#global-search-results');

      let currentHits = [];
      const update = () => {
        const q = input.value;
        if (!q.trim()) {
          currentHits = [];
          list.innerHTML = `<p style="font-size:0.84rem;color:var(--text-muted);text-align:center;margin:16px 0">${escapeHtml(t('searchHint'))}</p>`;
          return;
        }
        const hits = searchAllEntities(app.state, q);
        currentHits = hits;
        if (hits.length === 0) {
          list.innerHTML = `<p style="font-size:0.84rem;color:var(--text-muted);text-align:center;margin:16px 0">${escapeHtml(t('searchNoResults'))}</p>`;
          return;
        }
        list.innerHTML = hits
          .map(
            (h, i) => `
          <button type="button" class="search-hit" data-hit-idx="${i}">
            <span>${icon(h.icon, 17)}</span>
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:0.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" dir="auto">${escapeHtml(h.title)}</div>
              <div style="font-size:0.78rem;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" dir="auto">${escapeHtml(h.sub)}</div>
            </div>
            <span class="badge badge-neutral">${escapeHtml(h.badge)}</span>
          </button>`
          )
          .join('');

        list.querySelectorAll('[data-hit-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const hit = hits[Number(btn.dataset.hitIdx)];
            app.actions.closeModal({ force: true });
            app.actions.navigate(hit.route, hit.subtab);
          });
        });
      };

      input.addEventListener('input', update);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && currentHits.length > 0) {
          e.preventDefault();
          const hit = currentHits[0];
          app.actions.closeModal({ force: true });
          app.actions.navigate(hit.route, hit.subtab);
        }
      });
      setTimeout(() => input.focus(), 30);
    },
  });
}
