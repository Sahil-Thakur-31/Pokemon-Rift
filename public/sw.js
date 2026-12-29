// Offline support: the game itself works offline; playing others needs the same Wi-Fi.
// Pokémon pictures in art/ are kept the first time each one is shown, in a store of their own that updates don't empty.
// Raise ART only when pictures themselves are replaced.
const CACHE = 'pokemon-rift-v79', ART = 'pokemon-rift-art-1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './pokemon.js', './pokedex.js', './levelup.js',
  './css/app.css', './img/feature.png', './img/logo.svg', './js/data.js', './js/arenaart.js', './js/engine.js', './js/moves.js', './js/coach.js', './js/ui.js', './js/dexpage.js', './js/typepage.js', './js/morepage.js', './js/calc.js', './js/speedlist.js', './js/guidebook.js', './js/holdinfo.js', './js/momentum.js', './js/quiz.js', './js/riftquiz.js', './js/feel.js', './js/rivals.js', './js/replay.js', './js/riftrun.js', './js/rifttower.js', './js/daily.js', './js/resume.js', './js/paste.js', './js/qr.js', './js/draft.js', './js/cup.js', './js/online.js', './js/teams.js', './js/badges.js', './js/settings.js', './js/main.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
// Older versions kept the pictures together with the game's files: move them over before those stores go.
async function tidy() {
  const old = (await caches.keys()).filter(k => (k.startsWith('clash-arena-') || k.startsWith('pokemon-rift-')) && k !== CACHE && k !== ART);
  const art = await caches.open(ART);
  for (const k of old) {
    try {
      const c = await caches.open(k), reqs = (await c.keys()).filter(q => new URL(q.url).pathname.includes('/art/'));
      for (const q of reqs) if (k.startsWith('pokemon-rift-v') && !(await art.match(q))) { const r = await c.match(q); if (r) await art.put(q, r); }
    } catch {}
    await caches.delete(k);
  }
}
self.addEventListener('activate', e => { e.waitUntil(tidy()); self.clients.claim(); });
const keep = (req, r, to = CACHE) => { if (r.ok) { const copy = r.clone(); caches.open(to).then(c => c.put(req, copy)).catch(() => {}); } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.endsWith('/ws') || u.pathname.endsWith('/lan-info') || u.origin !== location.origin) return;
  // pictures rarely change: cache first
  if (u.pathname.includes('/art/')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => keep(e.request, r, ART))));
    return;
  }
  // network first so updates arrive, cache as fallback
  e.respondWith(fetch(e.request).then(r => keep(e.request, r))
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
