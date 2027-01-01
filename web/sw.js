const { CACHE, SHELL } = self.qrnow;

self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL))),
);

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("qrnow-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      ),
  ),
);

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }
  if (event.request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      caches
        .open(CACHE)
        .then(async (cache) => (await cache.match("/")) ?? fetch(event.request)),
    );
    return;
  }
  if (SHELL.includes(url.pathname) && !url.search) {
    event.respondWith(
      caches
        .open(CACHE)
        .then(
          async (cache) =>
            (await cache.match(event.request)) ?? fetch(event.request),
        ),
    );
    return;
  }
  if (
    (url.pathname.startsWith("/banks/") ||
      url.pathname.startsWith("/winkfold/")) &&
    !url.search
  ) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(event.request);
        if (hit) {
          return hit;
        }
        const res = await fetch(event.request);
        if (res.ok) {
          void cache.put(event.request, res.clone());
        }
        return res;
      }),
    );
  }
});
