const CACHE = "cadify-shell-v10";
const BASE = self.registration.scope;
const APP_SHELL = ["?v=cadify-10", "styles.css?v=cadify-10", "app.js?v=cadify-10", "manifest.webmanifest?v=cadify-10", "cadify-symbol-centered-512.png?v=cadify-10", "cadify-favicon-centered-64.png?v=cadify-10", "cadify-app-192.png?v=cadify-10", "cadify-app-512.png?v=cadify-10", "cadify-apple-touch.png?v=cadify-10", "icon.svg"].map((path) => new URL(path, BASE).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { body: event.data?.text() || "A family member checked in." }; }
  const title = String(payload.title || "Cadify · Family update").slice(0, 80);
  const body = String(payload.body || "A family member has arrived.").slice(0, 240);
  const target = typeof payload.url === "string" ? payload.url : BASE;
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: new URL("cadify-app-192.png", BASE).href,
    badge: new URL("cadify-favicon-centered-64.png", BASE).href,
    tag: "cadify-family-arrival",
    data: { target },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target = BASE;
  try {
    const parsed = new URL(event.notification.data?.target || BASE, BASE);
    if (parsed.origin === self.location.origin) target = parsed.href;
  } catch {}
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
    const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      await existing.navigate(target);
      return existing.focus();
    }
    return self.clients.openWindow(target);
  }));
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
