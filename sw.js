/**
 * StudyPulse Offline-First Service Worker.
 * - Precaches core shell cleanly with reload bypass (resilient to optional asset misses)
 * - Validates HTTP 200 + text/html before caching navigate responses (prevents captive-portal bricking)
 * - Uses event.waitUntil for background cache refresh and safe 503 fallback on offline misses
 */

const CACHE_NAME = 'studypulse-v1.7.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/views.css',
  './js/app.js',
  './js/db.js',
  './js/i18n.js',
  './js/icons.js',
  './js/utils.js',
  './js/planner.js',
  './js/sm2.js',
  './js/gpa.js',
  './js/attendance.js',
  './js/timer.js',
  './js/charts.js',
  './js/sample-data.js',
  './js/views/dashboard.js',
  './js/views/courses.js',
  './js/views/schedule.js',
  './js/views/focus.js',
  './js/views/flashcards.js',
  './js/views/notes.js',
  './js/views/insights.js',
  './js/views/tools.js',
  './js/views/search.js',
];

const OPTIONAL_ASSETS = [
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CORE_ASSETS.map(async (url) => {
          const res = await fetch(new Request(url, { cache: 'reload' }));
          if (res.ok) await cache.put(url, res);
        })
      );
      await Promise.allSettled(
        OPTIONAL_ASSETS.map(async (url) => {
          const res = await fetch(new Request(url, { cache: 'reload' }));
          if (res.ok) await cache.put(url, res);
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: Network-first with strict 200 text/html guard before caching
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const ct = res.headers.get('content-type') || '';
          if (res && res.ok && res.status === 200 && res.type === 'basic' && ct.includes('text/html')) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy)));
            return res;
          }
          // Non-200 or captive-portal response: serve cached app shell if available
          return caches.match('./index.html').then((cached) => cached || res);
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || new Response('Offline', { status: 503 }))
        )
    );
    return;
  }

  // Immutable versioned cache-first for static assets (prevents mixed-version ES module mismatches!)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok && res.status === 200 && res.type === 'basic') {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => new Response('Offline', { status: 503 }));
      })
    )
  );
});
