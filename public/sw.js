const CACHE = "near-shell-v2";
const SHELL = ["/", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/connection.html", "/connection.js", "/boot.js"];
async function network(request, timeout = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(request, { signal: controller.signal });
    await response.clone().arrayBuffer();
    return response;
  }
  finally { clearTimeout(timer); }
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    const html = await (await cache.match("/")).text();
    const assets = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map(m => m[1]);
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("near-shell-") && k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api") || url.pathname.startsWith("/media") || url.pathname === "/ws") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    // Build assets have immutable hashes. A slow VPN must not delay a cached app.
    if (url.pathname.startsWith("/assets/") && cached) return cached;
    try {
      const response = await network(event.request, cached ? 4000 : 20000);
      if (response.status >= 500 && cached) return cached;
      if (response.ok && response.type === "basic") await cache.put(event.request, response.clone());
      return response;
    } catch {
      return cached || (event.request.mode === "navigate" ? await cache.match("/") : null) ||
        new Response("Нет соединения. Откройте приложение после восстановления сети.", {status: 503, headers: {"Content-Type":"text/plain; charset=utf-8"}});
    }
  })());
});
