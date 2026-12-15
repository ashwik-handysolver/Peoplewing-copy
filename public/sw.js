// PeopleWing service worker — push notifications only (no caching)

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = { title: "PeopleWing", body: "You have a new notification" };
  try {
    if (event.data) data = event.data.json();
  } catch (e) {
    try { data = { title: "PeopleWing", body: event.data.text() }; } catch (_) {}
  }

  const title = data.title || "PeopleWing";
  const options = {
    body: data.body || data.message || "You have a new notification",
    icon: "/pwa-icon-192.png",
    badge: "/pwa-icon-192.png",
    tag: data.tag || ("peoplewing-" + Date.now()),
    renotify: true,
    requireInteraction: false,
    data: { url: data.url || data.link || "/" },
    vibrate: [200, 100, 200],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const allClients = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of allClients) {
      try {
        if (client.url.includes(self.location.origin)) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url);
          return;
        }
      } catch (_) {}
    }
    await clients.openWindow(url);
  })());
});
