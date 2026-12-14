import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, localDateFromIso, minutesToTime, renderMarkdown, timeToMinutes } from '../js/utils.js';
import { formatCountdown, setLang } from '../js/i18n.js';

test('date and time helpers avoid UTC off-by-one bugs', () => {
  assert.equal(addDays('2026-03-31', 1), '2026-04-01');
  assert.equal(diffDays('2026-05-10', '2026-05-15'), 5);
  assert.equal(diffDays('2026-05-15', '2026-05-10'), -5);
  assert.equal(timeToMinutes('14:35'), 875);
  assert.equal(minutesToTime(875), '14:35');
  assert.equal(localDateFromIso('2026-05-10'), '2026-05-10');
});

test('SCH-11: formatCountdown handles :00 minutes and 00:00 accurately', () => {
  setLang('en');
  const now = new Date(2026, 4, 10, 9, 30); // May 10, 09:30 local
  const pastMorning = formatCountdown('2026-05-10', '09:00', now);
  assert.equal(pastMorning.urgency, 'overdue');

  const pastMidnight = formatCountdown('2026-05-10', '00:00', now);
  assert.equal(pastMidnight.urgency, 'overdue');

  const upcoming = formatCountdown('2026-05-10', '12:00', now);
  assert.equal(upcoming.urgency, 'urgent');
});

test('renderMarkdown prevents XSS injection while rendering formatting', () => {
  const malicious = '# Hello <script>alert(1)</script>\n- [x] **Bold** & `code`\n[bad](javascript:alert(1)) and [ok](https://example.com)';
  const html = renderMarkdown(malicious);
  assert.ok(!html.includes('<script>'), 'Script tag must be escaped');
  assert.ok(!html.includes('href="javascript:'), 'javascript: URL must not become an active anchor');
  assert.ok(html.includes('href="https://example.com"'), 'https: URL should render as safe anchor');
  assert.ok(html.includes('<strong>Bold</strong>'));
  assert.ok(html.includes('md-inline-code'));
  assert.ok(html.includes('is-checked'));
});
