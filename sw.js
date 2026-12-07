const CACHE = 'mishkat-v1';
const SHELL = ['./','./index.html','./styles.css','./app.js','./manifest.webmanifest',
  './data/quran.json','./data/content.json','./data/duas.json','./data/sahifa.json',
  './data/kafi.json','./data/nahj.json','./data/radood.json',
  './icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) {
    if (e.request.destination === 'audio' || /\.mp3($|\?)/.test(u.pathname)) {
      e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(resp => {
        const cp = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, cp)).catch(() => {});
        return resp;
      }).catch(() => caches.match(e.request))));
    }
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(resp => {
    const cp = resp.clone();
    caches.open(CACHE).then(c => c.put(e.request, cp)).catch(() => {});
    return resp;
  }).catch(() => caches.match('./index.html'))));
});
