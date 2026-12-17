const version = "touchline-v1"
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(["/offline.html", "/icon-192.png"])))
})
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("touchline-") && key !== version)
            .map((key) => caches.delete(key)),
        ),
      ),
  )
})
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/offline.html")))
  }
})
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = event.notification.data?.id
  event.waitUntil(self.clients.openWindow(target ? "/match/" + encodeURIComponent(target) : "/favorites"))
})
