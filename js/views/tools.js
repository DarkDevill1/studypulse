/**
 * Study Tools Hub uniting Flashcards, Notes, and Courses under mobile navigation.
 */

import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../utils.js';
import { renderCoursesView } from './courses.js';
import { renderFlashcardsView } from './flashcards.js';
import { renderNotesView } from './notes.js';

export function renderToolsView(container, app) {
  const activeTab = app.state.subtab || 'flashcards';

  container.innerHTML = `
    <div class="subtabs" role="tablist">
      <button class="subtab-btn ${activeTab === 'flashcards' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'flashcards'}" data-subtab="flashcards">
        ${icon('cards', 16)} ${escapeHtml(t('navFlashcards'))}
      </button>
      <button class="subtab-btn ${activeTab === 'notes' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'notes'}" data-subtab="notes">
        ${icon('fileText', 16)} ${escapeHtml(t('navNotes'))}
      </button>
      <button class="subtab-btn ${activeTab === 'courses' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'courses'}" data-subtab="courses">
        ${icon('book', 16)} ${escapeHtml(t('navCourses'))}
      </button>
    </div>
    <div id="tools-tab-body"></div>
  `;

  container.querySelectorAll('[data-subtab]').forEach((b) => {
    b.addEventListener('click', () => app.actions.navigate('tools', b.dataset.subtab));
  });

  const body = container.querySelector('#tools-tab-body');
  if (activeTab === 'courses') renderCoursesView(body, app);
  else if (activeTab === 'notes') renderNotesView(body, app);
  else renderFlashcardsView(body, app);
}
