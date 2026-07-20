/* Kill-switch: the app moved from the site root to ./app/, which has its own
   service worker. Any browser still running the old root-scope worker picks up
   this file on its next update check, which unregisters it and clears its caches
   so the marketing page is never served from the old app cache. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.map(k => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then(clients => clients.forEach(c => c.navigate(c.url)))
  );
});
