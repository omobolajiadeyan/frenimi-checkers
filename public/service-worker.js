const CACHE_NAME = "frenimi-checkers-v2";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.svg",
  "./icon-512.svg",
  "./assets/js/checkers-core.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  event.respondWith(respond(event));
});

async function respond(event) {
  const cache = await caches.open(CACHE_NAME);
  const fromNetwork = fetch(event.request).then(async (response) => {
    // Copy the body before anything else can read it.
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  });

  // The page and its rules engine must come from the same release, so both are
  // loaded fresh whenever the network answers. Icons may come from the cache.
  const needsFresh = event.request.mode === "navigate" || event.request.destination === "script";
  const cached = await cache.match(event.request, { ignoreSearch: event.request.mode === "navigate" });
  if (!cached) return fromNetwork;
  if (needsFresh) return fromNetwork.catch(() => cached);
  event.waitUntil(fromNetwork.catch(() => undefined));
  return cached;
}
