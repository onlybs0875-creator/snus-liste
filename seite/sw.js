// Erst das Netz, sonst die letzte gespeicherte Fassung. So startet die App auch ohne Internet.
const LAGER = 'snus-liste', DATEIEN = ['./', 'stil.css', 'rechnen.js', 'web.js', 'app.js', 'katalog.json', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const lager = await caches.open(LAGER);
    try { const r = await fetch(e.request); if (r.ok) await lager.put(e.request, r.clone()); return r; }
    catch (f) { return await lager.match(e.request, { ignoreSearch: true, ignoreVary: true }) || Response.error(); }
  })());
});
