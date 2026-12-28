// 오프라인 대비: 접속되면 항상 최신 파일을 쓰고, 끊기면(또는 5초 넘게 느리면) 저장해 둔 파일을 씁니다.
const NAME = 'jinju-3';
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const files = await (await fetch('data/files.json')).json(), cache = await caches.open(NAME); await cache.addAll(files); self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('jinju-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME), saved = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.status === 200) cache.put(url.origin + url.pathname, r.clone()); return r; });
    if (!saved) return net; net.catch(() => {});
    return Promise.race([net.catch(() => saved), new Promise((r) => setTimeout(r, 5000, saved))]).then((r) => r.clone());
  })());
});
