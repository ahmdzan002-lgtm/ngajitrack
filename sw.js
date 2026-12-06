/**
 * Service Worker NgajiTrack PWA (Network-First untuk pembaruan instan)
 */
const CACHE_NAME = 'ngajitrack-pwa-v3';
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/style.css?v=3',
  './js/config.js?v=3',
  './js/icons.js?v=3',
  './js/api.js?v=3',
  './js/views.js?v=3',
  './js/app.js?v=3',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : null)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  if (url.origin.includes('script.google.com') || url.origin.includes('script.googleusercontent.com')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Network-First agar update HTML/CSS/JS langsung aktif, fallback ke cache saat offline
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
