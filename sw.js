/* Hors ligne : on sert la copie locale tout de suite et on la met à jour en arrière-plan. */
const CACHE = 'suivi-poulets-v3';
const FICHIERS = ['./', 'index.html', 'styles.css', 'calculs.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('suivi-poulets-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const copie = await c.match(e.request, { ignoreSearch: true });
    const reseau = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!copie) return reseau;
    e.waitUntil(reseau.catch(() => {}));
    return copie;
  }));
});
