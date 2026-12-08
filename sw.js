const CACHE = 'mishkat-v17';
const SHELL = ['./','./index.html','./styles.css?v=7','./app.js?v=7','./manifest.webmanifest',
  './data/quran.json','./data/content.json','./data/duas.json','./data/sahifa.json',
  './data/kafi.json','./data/nahj.json','./data/radood.json',
  './icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function netFirst(req, fb) {
  return fetch(req).then(resp => {
    const cp = resp.clone();
    caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {});
    return resp;
  }).catch(() => caches.match(req).then(hit => hit || (fb ? caches.match(fb) : undefined)));
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) {
    if (e.request.destination === 'font' || e.request.destination === 'style') {
      e.respondWith(caches.match(e.request).then(hit => { const net = fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)).catch(() => {}); return r; }).catch(() => hit); return hit || net; }));
      return;
    }
    if (e.request.destination === 'audio' || /\.mp3($|\?)/.test(u.pathname)) {
      e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(resp => {
        const cp = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, cp)).catch(() => {});
        return resp;
      }).catch(() => caches.match(e.request))));
    }
    return;
  }
  const p = u.pathname;
  const fresh = e.request.mode === 'navigate' || /\.(html|css|js)$/.test(p) || p.endsWith('/')
    || /\/(content|duas|sahifa|kafi|nahj|radood)\.json$/.test(p);
  if (fresh) { e.respondWith(netFirst(e.request, './index.html')); return; }
  e.respondWith(caches.match(e.request).then(r => r || netFirst(e.request)));
});
