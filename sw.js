const CACHE = 'careme-v3';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'i18n.js', 'photos.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(x => /^(careme|dosi)-/.test(x) && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Rete prima, cache se offline: gli aggiornamenti arrivano subito
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(e.request, c))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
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
