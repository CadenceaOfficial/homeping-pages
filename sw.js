const CACHE = "cadify-shell-v6";
const BASE = self.registration.scope;
const APP_SHELL = ["?v=cadify-6", "styles.css?v=cadify-6", "app.js?v=cadify-6", "manifest.webmanifest?v=cadify-6", "cadify-symbol-centered-512.png?v=cadify-6", "cadify-favicon-centered-64.png?v=cadify-6", "cadify-app-192.png?v=cadify-6", "cadify-app-512.png?v=cadify-6", "cadify-apple-touch.png?v=cadify-6", "icon.svg"].map((path) => new URL(path, BASE).href);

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
