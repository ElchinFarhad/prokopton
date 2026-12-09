// Offline support for Prokopton. Network-first for the app's own files so an
// update is picked up as soon as you're online; the cache is used offline.
// Requests to other origins (GitHub API) are never intercepted.
const CACHE = "prokopton-v4";
const ASSETS = [
  "./", "index.html", "css/styles.css", "js/app.js", "js/store.js", "js/wisdom.js", "js/wisdom-az.js", "js/i18n.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
  "fonts/cormorant-garamond-latin-400-italic.woff2", "fonts/cormorant-garamond-latin-500-normal.woff2",
  "fonts/cormorant-garamond-latin-500-italic.woff2", "fonts/cormorant-garamond-latin-600-normal.woff2",
  "fonts/cormorant-garamond-latin-ext-400-italic.woff2", "fonts/cormorant-garamond-latin-ext-500-normal.woff2",
  "fonts/cormorant-garamond-latin-ext-500-italic.woff2", "fonts/cormorant-garamond-latin-ext-600-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((r) => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
