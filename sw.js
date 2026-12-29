importScripts('version.js');
const CACHE = 'careme-' + self.APP_VERSION;
const FILES = ['./', 'style.css', 'version.js', 'app.js', 'core.js', 'i18n.js', 'photos.js', 'changelog.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'];
// La nuova versione viene scaricata intera e resta in attesa finché l'utente non sceglie di aggiornare
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(x => /^(careme|dosi)-/.test(x) && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'aggiorna') self.skipWaiting(); });
// Cache prima: file sempre della stessa versione, anche offline
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', self.registration.scope).pathname;
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const home = e.request.mode === 'navigate' && (u.pathname === root || u.pathname === root + 'index.html');
  e.respondWith(caches.open(CACHE).then(c => c.match(home ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const msg = { action: e.action || 'open', key: e.notification.data?.key };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs[0];
    if (c) { c.postMessage(msg); return e.action ? undefined : c.focus(); }
    return self.clients.openWindow(`./?azione=${msg.action}&dose=${encodeURIComponent(msg.key || '')}`);
  }));
});
