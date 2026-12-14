/**
 * High-DPI Canvas & SVG Charts Engine for StudyPulse.
 * Automatically adapts to Light/Dark CSS custom properties and RTL/LTR.
 */

import { addDays, escapeHtml, formatDurationCompact, localDateFromIso, toDateStr } from './utils.js';

function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    text: styles.getPropertyValue('--text').trim() || '#0F172A',
    muted: styles.getPropertyValue('--text-muted').trim() || '#64748B',
    border: styles.getPropertyValue('--border').trim() || '#E2E8F0',
    primary: styles.getPropertyValue('--primary').trim() || '#4F46E5',
    accent: styles.getPropertyValue('--accent').trim() || '#0D9488',
    surface: styles.getPropertyValue('--surface').trim() || '#FFFFFF',
    surfaceAlt: styles.getPropertyValue('--surface-alt').trim() || '#F1F5F9',
  };
}

function setupCanvas(canvas, height = 220) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(260, Math.floor(rect.width));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return { ctx, width, height };
}

/**
 * Draw 7-day Planned vs Actual Study Minutes grouped bar chart.
 */
export function drawWeeklyStudyChart(canvas, { focusLogs = [], studySessions = [], lang = 'en', todayStr = toDateStr() }) {
  if (!canvas || !canvas.parentElement) return;
  const colors = getThemeColors();
  const { ctx, width, height } = setupCanvas(canvas, 220);

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dStr = addDays(todayStr, -i);
    const actualMin = focusLogs
      .filter((l) => l.mode !== 'short_break' && l.mode !== 'long_break' && localDateFromIso(l.startedAt) === dStr)
      .reduce((s, l) => s + (Number(l.actualMinutes) || 0), 0);
    const plannedMin = studySessions
      .filter((s) => s.date === dStr && s.status !== 'missed')
      .reduce((sum, s) => sum + (Number(s.durationMinutes) || 0), 0);

    const dObj = new Date(dStr + 'T00:00:00');
    const label = new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { weekday: 'short' }).format(dObj);
    days.push({ date: dStr, label, actual: actualMin, planned: plannedMin });
  }

  const maxVal = Math.max(60, ...days.map((d) => Math.max(d.actual, d.planned)));
  const maxY = Math.ceil(maxVal / 30) * 30;

  const pad = { top: 20, right: 16, bottom: 34, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  ctx.clearRect(0, 0, width, height);
  ctx.font = '11px system-ui, -apple-system, sans-serif';

  // Horizontal grid lines
  const ticks = 4;
  ctx.strokeStyle = colors.border;
  ctx.fillStyle = colors.muted;
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= ticks; i++) {
    const val = (maxY / ticks) * i;
    const y = pad.top + plotH - (val / maxY) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(width - pad.right, y);
    ctx.stroke();

    const lbl =
      val >= 60
        ? lang === 'ar'
          ? `${(val / 60).toFixed(val % 60 === 0 ? 0 : 1)} س`
          : `${(val / 60).toFixed(val % 60 === 0 ? 0 : 1)}h`
        : lang === 'ar'
          ? `${Math.round(val)} د`
          : `${Math.round(val)}m`;
    ctx.fillText(lbl, pad.left - 8, y);
  }

  // Grouped bars
  const groupW = plotW / days.length;
  const barW = Math.max(8, Math.min(20, groupW * 0.28));
  const gap = 4;

  days.forEach((d, idx) => {
    const cx = pad.left + idx * groupW + groupW / 2;

    // Planned bar
    const pH = (d.planned / maxY) * plotH;
    ctx.fillStyle = colors.border;
    roundRectTop(ctx, cx - barW - gap / 2, pad.top + plotH - pH, barW, pH, 4);

    // Actual bar
    const aH = (d.actual / maxY) * plotH;
    ctx.fillStyle = colors.primary;
    roundRectTop(ctx, cx + gap / 2, pad.top + plotH - aH, barW, aH, 4);

    // X label
    ctx.fillStyle = colors.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(d.label, cx, pad.top + plotH + 10);
  });
}

function roundRectTop(ctx, x, y, w, h, r) {
  if (h <= 0) return;
  const rr = Math.min(r, h, w / 2);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw Course Study Time Donut Chart (SVG for crispness and accessible legend).
 */
export function renderCourseDistributionHtml({ courses = [], focusLogs = [], lang = 'en', emptyLabel = 'No study time logged yet' }) {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const minutesByCourse = new Map();
  let total = 0;

  for (const log of focusLogs) {
    if (log.mode === 'short_break' || log.mode === 'long_break') continue;
    const mins = Number(log.actualMinutes) || 0;
    if (mins <= 0) continue;
    const cid = log.courseId && courseMap.has(log.courseId) ? log.courseId : '__general__';
    minutesByCourse.set(cid, (minutesByCourse.get(cid) || 0) + mins);
    total += mins;
  }

  if (total === 0) {
    return `<div class="chart-empty">${escapeHtml(emptyLabel)}</div>`;
  }

  const slices = [...minutesByCourse.entries()]
    .map(([cid, mins]) => {
      const c = courseMap.get(cid);
      return {
        id: cid,
        label: c ? `${c.code || ''} ${c.name}`.trim() : (lang === 'ar' ? 'دراسة عامة' : 'General Study'),
        color: c ? c.color : '#64748B',
        minutes: mins,
        pct: Math.round((mins / total) * 100),
      };
    })
    .sort((a, b) => b.minutes - a.minutes);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const circles = slices
    .map((s) => {
      const len = (s.minutes / total) * circumference;
      const seg = `<circle cx="75" cy="75" r="${radius}" fill="none" stroke="${escapeHtml(s.color)}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 75 75)"/>`;
      offset += len;
      return seg;
    })
    .join('');

  const legend = slices
    .map(
      (s) => `
      <div class="donut-legend-item">
        <span class="donut-dot" style="background:${escapeHtml(s.color)}"></span>
        <span class="donut-label">${escapeHtml(s.label)}</span>
        <span class="donut-val">${formatDurationCompact(s.minutes, lang)} (${s.pct}%)</span>
      </div>`
    )
    .join('');

  return `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="Study time by course">
          <circle cx="75" cy="75" r="${radius}" fill="none" stroke="var(--surface-alt)" stroke-width="18"/>
          ${circles}
        </svg>
        <div class="donut-center">
          <div class="donut-total">${formatDurationCompact(total, lang)}</div>
        </div>
      </div>
      <div class="donut-legend">${legend}</div>
    </div>
  `;
}

/**
 * Render 28-day study activity heatmap.
 */
export function renderHeatmapHtml({ focusLogs = [], studySessions = [], lang = 'en', todayStr = toDateStr() }) {
  const minutesByDate = new Map();

  for (const log of focusLogs) {
    if (log.mode === 'short_break' || log.mode === 'long_break') continue;
    const d = localDateFromIso(log.startedAt);
    if (!d) continue;
    minutesByDate.set(d, (minutesByDate.get(d) || 0) + (Number(log.actualMinutes) || 0));
  }
  for (const sess of studySessions) {
    if (sess.status !== 'completed') continue;
    if (!minutesByDate.has(sess.date)) {
      minutesByDate.set(sess.date, Number(sess.actualMinutes || sess.durationMinutes) || 0);
    }
  }

  const cells = [];
  for (let i = 27; i >= 0; i--) {
    const dStr = addDays(todayStr, -i);
    const mins = minutesByDate.get(dStr) || 0;
    let level = 0;
    if (mins >= 120) level = 4;
    else if (mins >= 60) level = 3;
    else if (mins >= 30) level = 2;
    else if (mins > 0) level = 1;

    const tip = `${dStr}: ${formatDurationCompact(mins, lang)}`;
    cells.push(`<div class="heat-cell level-${level}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"></div>`);
  }

  return `<div class="heatmap-grid">${cells.join('')}</div>`;
}

/**
 * Compute consecutive study streak (days ending today or yesterday with >= 1 completed focus/study session).
 */
export function computeStudyStreak({ focusLogs = [], studySessions = [], todayStr = toDateStr() }) {
  const activeDates = new Set();
  for (const l of focusLogs) {
    if (l.mode !== 'short_break' && l.mode !== 'long_break' && (Number(l.actualMinutes) || 0) > 0) {
      activeDates.add(localDateFromIso(l.startedAt));
    }
  }
  for (const s of studySessions) {
    if (s.status === 'completed') activeDates.add(s.date);
  }

  let streak = 0;
  let cursor = activeDates.has(todayStr) ? todayStr : addDays(todayStr, -1);
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
