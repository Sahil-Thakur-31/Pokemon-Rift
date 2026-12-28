// Offline support: the game itself works offline; playing others needs the same Wi-Fi.
// Pokémon pictures in art/ are cached the first time each one is shown.
const CACHE = 'pokemon-rift-v67';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './pokemon.js', './pokedex.js', './levelup.js',
  './css/app.css', './img/feature.png', './img/logo.svg', './js/data.js', './js/arenaart.js', './js/engine.js', './js/moves.js', './js/coach.js', './js/ui.js', './js/dexpage.js', './js/typepage.js', './js/morepage.js', './js/holdinfo.js', './js/momentum.js', './js/quiz.js', './js/riftquiz.js', './js/feel.js', './js/rivals.js', './js/replay.js', './js/riftrun.js', './js/rifttower.js', './js/daily.js', './js/qr.js', './js/draft.js', './js/cup.js', './js/online.js', './js/teams.js', './js/main.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('clash-arena-') || k.startsWith('pokemon-rift-')) && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
const keep = (req, r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.endsWith('/ws') || u.pathname.endsWith('/lan-info') || u.origin !== location.origin) return;
  // pictures rarely change: cache first
  if (u.pathname.includes('/art/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => keep(e.request, r))));
    return;
  }
  // network first so updates arrive, cache as fallback
  e.respondWith(fetch(e.request).then(r => keep(e.request, r))
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
