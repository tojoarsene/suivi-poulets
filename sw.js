/* Hors ligne : l'application est servie depuis une copie locale complète.
   À CHAQUE MISE À JOUR DU SITE, change le numéro de VERSION : tous les fichiers sont alors
   retéléchargés ensemble, sans mélange entre ancienne et nouvelle version. */
const VERSION = 4;
const CACHE = 'suivi-poulets-v' + VERSION;
const FICHIERS = ['./', 'index.html', 'styles.css', 'calculs.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('suivi-poulets-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
