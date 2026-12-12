
/* =========================================
   STUDY HUB ZIM
   PUSH NOTIFICATIONS + SMART CACHING
========================================= */

const CACHE_NAME = "studyhub-zim-v5";

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.png"
];

/* =========================================
   1. INSTALL
========================================= */

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const file of APP_FILES) {
        try {
          await cache.add(file);
        } catch (error) {
          console.warn("Could not cache:", file, error);
        }
      }
    })
  );

  self.skipWaiting();
});

/* =========================================
   2. ACTIVATE
========================================= */

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("studyhub-zim-") &&
              key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

/* =========================================
   3. RECEIVE PHONE NOTIFICATIONS
========================================= */

self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {
      title: "Study Hub Zim",
      body: event.data
        ? event.data.text()
        : "You have a new notification."
    };
  }

  const title = data.title || "Study Hub Zim";

  const options = {
    body: data.body || "You have a new notification.",
    icon: "./icon.png",
    badge: "./icon.png",

    data: {
      url: data.url || "./index.html"
    },

    tag: data.type || "studyhub-notification",
    renotify: true,
    vibrate: [200, 100, 200]
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

/* =========================================
   4. OPEN PAGE WHEN NOTIFICATION IS TAPPED
========================================= */

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || "./index.html",
    self.location.origin
  );

  if (targetUrl.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(async (clientList) => {

      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin)) {
          await client.navigate(targetUrl.href);
          return client.focus();
        }
      }

      return clients.openWindow(targetUrl.href);
    })
  );
});

/* =========================================
   5. SMART CACHING
========================================= */

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only cache GET requests from this website.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Never cache API requests or authentication endpoints.
  if (
    url.pathname.includes("/rest/") ||
    url.pathname.includes("/auth/") ||
    url.pathname.includes("/functions/") ||
    url.pathname.includes("/storage/")
  ) {
    return;
  }

  // HTML pages: network first, cache fallback.
  if (
    request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith("/")
  ) {

    event.respondWith(
      fetch(request)
        .then((response) => {

          if (response.ok) {
            const copy = response.clone();

            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
            });
          }

          return response;
        })
        .catch(async () => {

          const cached = await caches.match(request);

          if (cached) return cached;

          const homepage = await caches.match("./index.html");

          if (homepage) return homepage;

          return new Response(
            "You are offline. Please reconnect to the internet.",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain"
              }
            }
          );
        })
    );

    return;
  }

  // Static resources: cache first, then network.
  event.respondWith(
    caches.match(request).then(async (cached) => {

      if (cached) {
        return cached;
      }

      try {
        const response = await fetch(request);

        if (response.ok) {
          const copy = response.clone();

          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, copy);
        }

        return response;

      } catch (error) {

        return new Response(
          "Resource unavailable. Please reconnect.",
          {
            status: 503,
            headers: {
              "Content-Type": "text/plain"
            }
          }
        );
      }
    })
  );
});
