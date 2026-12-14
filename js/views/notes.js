/**
 * Notes per Course View:
 * - Targeted search DOM updates (never loses input focus while typing!)
 * - Mobile-friendly Markdown quick formatting toolbar (Heading, Bold, Italic, Checklist, List, Code, Quote)
 * - Full-note Reader modal with rendered Markdown & Copy-to-Clipboard
 * - Bidirectional text support (dir="auto") for mixed Arabic/English content
 */

import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { countWords, escapeHtml, generateId, hexToRgba, renderMarkdown } from '../utils.js';
import { openFlashcardModal } from './flashcards.js';

function insertMarkdownSnippet(textarea, before, after = '', placeholder = '') {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end) || placeholder;
  const nextVal = textarea.value.slice(0, start) + before + selected + after + textarea.value.slice(end);
  textarea.value = nextVal;
  const cursorStart = start + before.length;
  const cursorEnd = cursorStart + selected.length;
  textarea.focus();
  textarea.setSelectionRange(cursorStart, cursorEnd);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function openNoteReaderModal(app, note) {
  const course = app.state.courses.find((c) => c.id === note.courseId);
  const color = course?.color || '#4F46E5';

  const bodyHtml = `
    <div class="stack-md">
      <div class="row-wrap">
        ${course ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(course.code)} — ${escapeHtml(course.name)}</span>` : ''}
        ${(note.tags || []).map((tg) => `<span class="badge badge-neutral">#${escapeHtml(tg)}</span>`).join('')}
        <span style="font-size:0.78rem;color:var(--text-muted)">${escapeHtml(t('wordsCount', { n: countWords(note.content) }))}</span>
      </div>
      <div class="md-preview" dir="auto">${renderMarkdown(note.content)}</div>
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" id="reader-card-btn">${icon('cards', 15)} ${escapeHtml(t('createCardFromNote'))}</button>
    <button type="button" class="btn btn-secondary" id="reader-copy-btn">${escapeHtml(t('copyNote'))}</button>
    <button type="button" class="btn btn-primary" id="reader-edit-btn">${icon('edit', 15)} ${escapeHtml(t('edit'))}</button>
    <button type="button" class="btn btn-ghost" data-modal-close>${escapeHtml(t('close'))}</button>
  `;

  app.actions.openModal({
    title: note.title,
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      modalEl.querySelector('#reader-card-btn')?.addEventListener('click', () => {
        app.actions.closeModal({ force: true });
        openFlashcardModal(app, null, {
          courseId: note.courseId || '',
          deckName: note.title.slice(0, 50),
          front: note.title,
          back: note.content.slice(0, 400),
          tags: note.tags || [],
        });
      });
      modalEl.querySelector('#reader-copy-btn')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(`${note.title}\n\n${note.content}`);
          app.actions.toast(t('noteCopiedToast'));
        } catch (_) {
          // Fallback ignored if clipboard blocked
        }
      });
      modalEl.querySelector('#reader-edit-btn')?.addEventListener('click', () => {
        app.actions.closeModal({ force: true });
        openNoteModal(app, note);
      });
    },
  });
}

export function openNoteModal(app, existing = null) {
  const { courses } = app.state;
  const isEdit = Boolean(existing);

  const bodyHtml = `
    <form id="note-form" class="form-grid">
      <div class="form-row-2">
        <div class="field">
          <label for="nt-title">${escapeHtml(t('noteTitle'))} *</label>
          <input id="nt-title" name="title" class="input" dir="auto" required maxlength="120" value="${escapeHtml(existing?.title || '')}">
        </div>
        <div class="field">
          <label for="nt-course">${escapeHtml(t('navCourses'))}</label>
          <select id="nt-course" name="courseId" class="select">
            <option value="">${escapeHtml(t('general'))}</option>
            ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${existing?.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="field">
        <div class="row-between">
          <label for="nt-content">${escapeHtml(t('noteContent'))}</label>
          <div class="row-wrap" style="gap:4px">
            <button type="button" class="chip-btn active" data-md-mode="write">${escapeHtml(t('writeTab'))}</button>
            <button type="button" class="chip-btn" data-md-mode="preview">${escapeHtml(t('previewTab'))}</button>
          </div>
        </div>
        <div id="md-toolbar" class="row-wrap" style="gap:4px;margin-bottom:4px">
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="h2" title="Heading">H2</button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="bold" title="Bold"><strong>B</strong></button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="italic" title="Italic"><em>I</em></button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="check" title="Checklist">☑</button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="list" title="Bullet list">•</button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="code" title="Inline code">&lt;/&gt;</button>
          <button type="button" class="btn btn-sm btn-secondary" data-md-ins="quote" title="Quote">❝</button>
        </div>
        <textarea id="nt-content" name="content" class="textarea" dir="auto" style="min-height:190px;font-family:var(--font-mono);font-size:0.88rem">${escapeHtml(existing?.content || '')}</textarea>
        <div id="nt-preview" class="card md-preview" dir="auto" style="min-height:190px;display:none"></div>
      </div>

      <div class="field">
        <label for="nt-tags">${escapeHtml(t('tags'))}</label>
        <input id="nt-tags" name="tags" class="input" dir="auto" placeholder="${escapeHtml(t('placeholderNoteTags'))}" value="${escapeHtml((existing?.tags || []).join(', '))}">
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>${escapeHtml(t('cancel'))}</button>
    <button type="submit" form="note-form" class="btn btn-primary">${icon('check', 16)} ${escapeHtml(t('save'))}</button>
  `;

  app.actions.openModal({
    title: isEdit ? t('edit') : t('addNote'),
    bodyHtml,
    footerHtml,
    onMount(modalEl) {
      const ta = modalEl.querySelector('#nt-content');
      const prev = modalEl.querySelector('#nt-preview');
      const toolbar = modalEl.querySelector('#md-toolbar');

      toolbar.querySelectorAll('[data-md-ins]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.mdIns;
          if (kind === 'h2') insertMarkdownSnippet(ta, '## ', '', 'Heading');
          else if (kind === 'bold') insertMarkdownSnippet(ta, '**', '**', 'bold');
          else if (kind === 'italic') insertMarkdownSnippet(ta, '*', '*', 'italic');
          else if (kind === 'check') insertMarkdownSnippet(ta, '- [ ] ', '', 'Task');
          else if (kind === 'list') insertMarkdownSnippet(ta, '- ', '', 'Item');
          else if (kind === 'code') insertMarkdownSnippet(ta, '`', '`', 'code');
          else if (kind === 'quote') insertMarkdownSnippet(ta, '> ', '', 'Note');
        });
      });

      modalEl.querySelectorAll('[data-md-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const isPrev = btn.dataset.mdMode === 'preview';
          modalEl.querySelectorAll('[data-md-mode]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          if (isPrev) {
            prev.innerHTML = renderMarkdown(ta.value);
            ta.style.display = 'none';
            toolbar.style.display = 'none';
            prev.style.display = 'block';
          } else {
            ta.style.display = 'block';
            toolbar.style.display = 'flex';
            prev.style.display = 'none';
          }
        });
      });

      modalEl.querySelector('#note-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const title = String(fd.get('title') || '').trim();
        if (!title) return;
        const now = new Date().toISOString();
        const tags = String(fd.get('tags') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const item = {
          id: existing?.id || generateId('nt'),
          courseId: String(fd.get('courseId') || ''),
          title,
          content: String(fd.get('content') || ''),
          tags,
          pinned: Boolean(existing?.pinned),
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        };
        await app.actions.saveItem('notes', item);
        app.actions.closeModal({ force: true });
      });
    },
  });
}

function renderNotesGrid(gridSlot, app) {
  const { courses, notes, ui } = app.state;
  const filterCourse = ui.noteFilterCourse || '';
  const query = (ui.noteQuery || '').trim().toLowerCase();
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  const filtered = notes
    .filter((nt) => {
      if (filterCourse && nt.courseId !== filterCourse) return false;
      if (query) {
        const hay = `${nt.title} ${nt.content} ${(nt.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  if (filtered.length === 0) {
    gridSlot.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${icon('fileText', 26)}</div>
        <h3>${escapeHtml(query ? t('searchNoResults') : t('noNotesYet'))}</h3>
        <button class="btn btn-primary" data-action="add-note">${icon('plus', 16)} ${escapeHtml(t('addNote'))}</button>
      </div>
    `;
    gridSlot.querySelector('[data-action="add-note"]')?.addEventListener('click', () => openNoteModal(app));
    return;
  }

  gridSlot.innerHTML = `
    <div class="grid-2">
      ${filtered
        .map((nt) => {
          const c = courseMap.get(nt.courseId);
          const color = c?.color || '#4F46E5';
          const words = countWords(nt.content);
          return `
            <article class="card card-interactive course-card stack-sm" style="--course-color:${escapeHtml(color)}">
              <div class="row-between" style="align-items:flex-start">
                <div style="min-width:0;cursor:pointer;flex:1" data-read-note="${escapeHtml(nt.id)}">
                  <div class="row-wrap" style="gap:6px;margin-bottom:4px">
                    ${c ? `<span class="course-chip" style="background:${hexToRgba(color, 0.14)};color:${escapeHtml(color)}">${escapeHtml(c.code)}</span>` : ''}
                    ${nt.pinned ? `<span class="badge badge-warning">${icon('pin', 12)} ${escapeHtml(t('pinned'))}</span>` : ''}
                  </div>
                  <h3 style="margin:0;font-size:1.02rem" dir="auto">${escapeHtml(nt.title)}</h3>
                </div>
                <div class="row-wrap" style="gap:2px">
                  <button class="icon-btn icon-btn-sm" title="${escapeHtml(nt.pinned ? t('unpinNote') : t('pinNote'))}" aria-label="${escapeHtml(nt.pinned ? t('unpinNote') : t('pinNote'))}" data-pin-note="${escapeHtml(nt.id)}">${icon('pin', 15)}</button>
                  <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('edit'))}: ${escapeHtml(nt.title)}" data-edit-note="${escapeHtml(nt.id)}">${icon('edit', 15)}</button>
                  <button class="icon-btn icon-btn-sm" aria-label="${escapeHtml(t('delete'))}: ${escapeHtml(nt.title)}" data-delete-note="${escapeHtml(nt.id)}">${icon('trash', 15)}</button>
                </div>
              </div>

              <div class="md-preview" dir="auto" style="max-height:165px;overflow:hidden;cursor:pointer;mask-image:linear-gradient(180deg,#000 72%,transparent)" data-read-note="${escapeHtml(nt.id)}">
                ${renderMarkdown(nt.content)}
              </div>

              <div class="row-between" style="font-size:0.76rem;color:var(--text-muted);margin-top:auto">
                <div class="row-wrap" style="gap:4px">
                  ${(nt.tags || []).map((tg) => `<span class="badge badge-neutral">#${escapeHtml(tg)}</span>`).join('')}
                </div>
                <button type="button" class="btn btn-sm btn-ghost" data-read-note="${escapeHtml(nt.id)}">${escapeHtml(t('wordsCount', { n: words }))}</button>
              </div>
            </article>`;
        })
        .join('')}
    </div>
  `;

  gridSlot.querySelectorAll('[data-read-note]').forEach((el) => {
    el.addEventListener('click', () => {
      const nt = notes.find((x) => x.id === el.dataset.readNote);
      if (nt) openNoteReaderModal(app, nt);
    });
  });
  gridSlot.querySelectorAll('[data-pin-note]').forEach((b) => {
    b.addEventListener('click', async () => {
      const nt = notes.find((x) => x.id === b.dataset.pinNote);
      if (nt) await app.actions.saveItem('notes', { ...nt, pinned: !nt.pinned });
    });
  });
  gridSlot.querySelectorAll('[data-edit-note]').forEach((b) => {
    b.addEventListener('click', () => {
      const nt = notes.find((x) => x.id === b.dataset.editNote);
      if (nt) openNoteModal(app, nt);
    });
  });
  gridSlot.querySelectorAll('[data-delete-note]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm(t('confirmDelete'))) return;
      await app.actions.deleteItem('notes', b.dataset.deleteNote);
    });
  });
}

export function renderNotesView(container, app) {
  const { courses, ui } = app.state;
  const filterCourse = ui.noteFilterCourse || '';

  container.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(t('notesTitle'))}</h2>
      <button class="btn btn-primary" data-action="add-note">${icon('plus', 16)} ${escapeHtml(t('addNote'))}</button>
    </div>

    <div class="filter-bar">
      <select class="select" style="width:auto;min-height:38px;padding:4px 10px;font-size:0.86rem" data-note-course aria-label="${escapeHtml(t('allCourses'))}">
        <option value="">${escapeHtml(t('allCourses'))}</option>
        ${courses.map((c) => `<option value="${escapeHtml(c.id)}" ${filterCourse === c.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}
      </select>
      <input type="search" id="notes-search-input" class="input" dir="auto" style="flex:1;min-width:170px;min-height:38px" placeholder="${escapeHtml(t('searchPlaceholder'))}" value="${escapeHtml(ui.noteQuery || '')}" data-note-search>
    </div>

    <div id="notes-grid-slot"></div>
  `;

  const gridSlot = container.querySelector('#notes-grid-slot');
  renderNotesGrid(gridSlot, app);

  container.querySelector('[data-action="add-note"]')?.addEventListener('click', () => openNoteModal(app));
  container.querySelector('[data-note-course]')?.addEventListener('change', (e) => {
    app.state.ui.noteFilterCourse = e.target.value;
    renderNotesGrid(gridSlot, app);
  });
  // Targeted update preserves input focus & caret position on every keystroke!
  container.querySelector('[data-note-search]')?.addEventListener('input', (e) => {
    app.state.ui.noteQuery = e.target.value;
    renderNotesGrid(gridSlot, app);
  });
}
