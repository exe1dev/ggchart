// L'app si apre anche senza rete. I prezzi non passano di qui: li tiene l'archivio delle candele.
const NOME = 'ggchart-v1';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(NOME).then((c) => c.addAll(['./', './logo.svg', './manifest.webmanifest'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== NOME).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const metti = async (r) => { if (r.ok) (await caches.open(NOME)).put(e.request, r.clone()); return r; };
  // la pagina: prima la rete, così gli aggiornamenti arrivano; i file col nome che cambia: prima la copia
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(metti).catch(() => caches.match('./')));
  else e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then(metti)));
});
