// Legacy v1/v2 names have no scope and may be shared by multiple deployments.
const PREFIX = 'football-shuffler:' + encodeURIComponent(self.registration.scope) + ':v';
const VERSION = 7;
const CACHE = PREFIX + VERSION;
const ASSETS = ['./', './index.html', './rotation.js', './rotation-engine.js', './rotation-session.js', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => {
      if (!key.startsWith(PREFIX)) return false;
      const version = key.slice(PREFIX.length);
      return /^[1-9]\d*$/.test(version) && Number(version) < VERSION;
    }).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE)
    .then(cache => cache.match(event.request))
    .then(cached => cached || fetch(event.request)));
});
