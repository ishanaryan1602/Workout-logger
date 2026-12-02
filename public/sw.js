const CACHE_NAME = "form-shell-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("form-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)),
    )).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone();
      void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      return response;
    }).catch(() => caches.match(request).then((cached) => cached || caches.match("/").then((home) => home || new Response("<!doctype html><meta name=viewport content=\"width=device-width, initial-scale=1\"><style>body{font:14px system-ui;display:grid;place-items:center;min-height:95vh;text-align:center;background:#fff;color:#171717}@media(prefers-color-scheme:dark){body{background:#0c0c0c;color:#eee}}button{padding:10px 18px;border-radius:10px;border:1px solid #888}</style><main><h3>No internet connection</h3><p>Reconnect to load this page.</p><button onclick=\"location.reload()\">Try again</button></main><script>addEventListener(\"online\",()=>location.reload())</script>", {headers:{"Content-Type":"text/html; charset=utf-8"}})))));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      const copy = response.clone();
      void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      return response;
    })));
  }
});
