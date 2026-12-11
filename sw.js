const VERSION = "0ac690ba0548";
const FILES = ["./","./css/app.css","./data/book.json","./data/glossary.json","./data/methods.json","./icons/icon-192.png","./icons/icon-512.png","./index.html","./js/icons.js","./js/mascot.js","./js/render.js","./manifest.webmanifest","./reader.css","./reader.js"];
const CACHE = `csqr-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const file of FILES) {
      const response = await fetch(new Request(file, { cache: "reload" }));
      if (!response.ok) throw new Error(`Не удалось закэшировать ${file}: ${response.status}`);
      await cache.put(file, response);
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith("csqr-") && key !== CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cached = (await caches.match("./index.html")) || (await caches.match("./"));
      return cached || fetch(req);
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    return cached || fetch(req);
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});
