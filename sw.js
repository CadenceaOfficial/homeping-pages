const CACHE = "cadify-shell-v5";
const BASE = self.registration.scope;
const APP_SHELL = ["?v=cadify-5", "styles.css?v=cadify-5", "app.js?v=cadify-5", "manifest.webmanifest?v=cadify-5", "cadify-symbol-512.png?v=cadify-5", "cadify-favicon-64.png?v=cadify-5", "cadify-app-192.png?v=cadify-5", "cadify-app-512.png?v=cadify-5", "cadify-apple-touch.png?v=cadify-5", "icon.svg"].map((path) => new URL(path, BASE).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match(event.request).then((cached) => cached || caches.match(BASE))));
});
