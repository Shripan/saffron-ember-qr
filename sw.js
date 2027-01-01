/**
 * TableQR — Lightweight PWA Service Worker (#5)
 * Network-first for app shell so updates arrive immediately while keeping
 * offline fallback smooth. Never caches Supabase/Auth/external API calls.
 */
const CACHE_NAME = 'tableqr-shell-v21';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './css/styles.css',
  './js/supabase-config.js',
  './js/qr.js',
  './js/store.js',
  './js/supabase-sync.js',
  './js/i18n.js',
  './js/illustrations.js',
  './js/customer.js',
  './js/tables.js',
  './js/kitchen.js',
  './js/admin.js',
  './js/superadmin.js',
  './js/motion.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept cross-origin APIs (Supabase, Google Fonts, CDNs)
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
