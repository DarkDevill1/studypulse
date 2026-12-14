/**
 * Shared utility helpers: ID generation, local date/time arithmetic,
 * safe HTML escaping, XSS-safe Markdown rendering, and color helpers.
 */

export const COURSE_COLORS = [
  '#4F46E5', // Indigo
  '#0D9488', // Teal
  '#E11D48', // Rose
  '#D97706', // Amber
  '#2563EB', // Blue
  '#7C3AED', // Violet
  '#059669', // Emerald
  '#DC2626', // Red
  '#0891B2', // Cyan
  '#C026D3', // Fuchsia
];

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`;
}

/**
 * Returns local YYYY-MM-DD string (never UTC-shifted).
 */
export function toDateStr(date = new Date()) {
  const d = date instanceof Date ? date : parseDateStr(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parses YYYY-MM-DD strictly in local time at midnight.
 */
export function parseDateStr(str) {
  if (str instanceof Date) return new Date(str.getFullYear(), str.getMonth(), str.getDate());
  if (!str || typeof str !== 'string') return new Date();
  const [y, m, d] = str.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

/**
 * Extract local YYYY-MM-DD from an ISO timestamp or YYYY-MM-DD string.
 * Prevents UTC midnight shift bugs in streaks, daily totals, and charts.
 */
export function localDateFromIso(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return typeof val === 'string' ? val.slice(0, 10) : '';
  return toDateStr(d);
}

export function addDays(dateStr, days) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/**
 * Signed integer days from dateA to dateB (dateB - dateA).
 */
export function diffDays(dateStrA, dateStrB) {
  const a = parseDateStr(dateStrA);
  const b = parseDateStr(dateStrB);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getDayOfWeek(dateStr) {
  return parseDateStr(dateStr).getDay(); // 0=Sun..6=Sat
}

export function timeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return 0;
  return clamp(parts[0] * 60 + parts[1], 0, 1440);
}

export function minutesToTime(totalMinutes) {
  const m = clamp(Math.round(totalMinutes), 0, 1439);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function nowTimeStr(now = new Date()) {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function roundTo(num, decimals = 2) {
  const factor = Math.pow(10, decimals);
  return Math.round((Number(num) + Number.EPSILON) * factor) / factor;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Lightweight XSS-safe Markdown to HTML renderer.
 * Always escapes raw HTML first, then applies formatting rules.
 */
export function renderMarkdown(rawText) {
  if (!rawText) return '';
  const escaped = escapeHtml(rawText).replace(/\r\n/g, '\n');

  // Extract fenced code blocks first so inline rules don't touch them
  const codeBlocks = [];
  let text = escaped.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="md-pre"><code class="md-code-block">${code.replace(/\n$/, '')}</code></pre>`);
    return `\u0000CODEBLOCK_${idx}\u0000`;
  });

  const lines = text.split('\n');
  const html = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { html.push('</ul>'); inUl = false; }
    if (inOl) { html.push('</ol>'); inOl = false; }
  };

  const inlineFormat = (line) => {
    return line
      .replace(/`([^`\n]+)`/g, '<code class="md-inline-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^\u0000CODEBLOCK_(\d+)\u0000$/.test(trimmed)) {
      closeLists();
      html.push(trimmed);
      continue;
    }
    if (!trimmed) {
      closeLists();
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      closeLists();
      const level = hMatch[1].length;
      html.push(`<h${level + 1} class="md-h${level}">${inlineFormat(hMatch[2])}</h${level + 1}>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      closeLists();
      html.push('<hr class="md-hr">');
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('&gt; ')) {
      closeLists();
      html.push(`<blockquote class="md-quote">${inlineFormat(trimmed.slice(5))}</blockquote>`);
      continue;
    }

    // Checklist items
    const checkMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) { html.push('<ul class="md-ul md-checklist">'); inUl = true; }
      const checked = checkMatch[1].toLowerCase() === 'x';
      html.push(`<li class="md-check-item ${checked ? 'is-checked' : ''}"><span class="md-checkbox" aria-hidden="true">${checked ? '✓' : ''}</span><span>${inlineFormat(checkMatch[2])}</span></li>`);
      continue;
    }

    // Unordered list
    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) { html.push('<ul class="md-ul">'); inUl = true; }
      html.push(`<li>${inlineFormat(ulMatch[1])}</li>`);
      continue;
    }

    // Ordered list
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (!inOl) { html.push('<ol class="md-ol">'); inOl = true; }
      html.push(`<li>${inlineFormat(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    html.push(`<p class="md-p">${inlineFormat(trimmed)}</p>`);
  }

  closeLists();

  let output = html.join('\n');
  output = output.replace(/\u0000CODEBLOCK_(\d+)\u0000/g, (_, idx) => codeBlocks[Number(idx)] || '');
  return output;
}

export function debounce(fn, waitMs = 200) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

export function hexToRgba(hex, alpha = 0.15) {
  const clean = (hex || '#4F46E5').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function countWords(text) {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).length;
}

export function formatDurationCompact(minutes, lang = 'en') {
  const mins = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (lang === 'ar') {
    if (h > 0 && m > 0) return `${h} س ${m} د`;
    if (h > 0) return `${h} س`;
    return `${m} د`;
  }
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}
