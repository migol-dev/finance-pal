const CACHE_VERSION = "fp-v3.0.1";
const APP_SHELL_URLS = [
  "/",
  "/manifest.webmanifest",
  "/theme-init.js",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
const BLOCKED_PATH_PREFIXES = ["/api/", "/oauth/"];

function resolveSafeSameOriginUrl(rawUrl, origin) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return "/";
  }

  let parsed;
  try {
    parsed = new URL(rawUrl, origin);
  } catch {
    return "/";
  }

  if (parsed.origin !== origin) {
    return "/";
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "/";
  }

  if (BLOCKED_PATH_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) {
    return "/";
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function isAllowedClientOrigin(event, origin) {
  const eventOrigin = typeof event?.origin === "string" ? event.origin : "";
  if (eventOrigin !== "" && eventOrigin !== origin) {
    return false;
  }

  if (typeof event?.source?.url === "string") {
    try {
      if (new URL(event.source.url).origin !== origin) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

function isCacheableSameOriginRequest(request, url, origin) {
  if (!request || request.method !== "GET") {
    return false;
  }

  if (url.origin !== origin) {
    return false;
  }

  if (["localhost", "127.0.0.1"].includes(url.hostname)) {
    return false;
  }

  if (BLOCKED_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return false;
  }

  return true;
}

function isSameOriginClientUrl(clientUrl, origin) {
  try {
    return new URL(clientUrl).origin === origin;
  } catch {
    return false;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      Promise.allSettled(APP_SHELL_URLS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((cacheName) => cacheName !== CACHE_VERSION)
          .map((cacheName) => caches.delete(cacheName))
      )
    )
  );
  self.clients.claim();
});

// Service Worker para Web Push y Notificaciones Locales - Finance Pal
function buildNotificationOptions(data = {}) {
  const silent = Boolean(data.silent);
  const vibrate = silent ? undefined : (Array.isArray(data.vibrate) ? data.vibrate : [100, 50, 100]);
  const safeUrl = resolveSafeSameOriginUrl(data.url || data.data?.url, self.location.origin);
  return {
    body: data.body || "Tienes un recordatorio pendiente.",
    icon: data.icon || "/icon-192.png",
    badge: data.badge || "/icon-192.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    silent,
    vibrate,
    data: {
      ...(data.data || {}),
      url: safeUrl,
      dateOfArrival: Date.now(),
    },
    actions: [
      {
        action: "explore",
        title: "Abrir Finance Pal",
      },
    ],
  };
}

self.addEventListener("push", (event) => {
  let data = {
    title: "Finance Pal",
    body: "Tienes un recordatorio pendiente.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    url: "/",
  };

  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch (e) {
    if (event.data) {
      data.body = event.data.text();
    }
  }

  const options = buildNotificationOptions(data);
  event.waitUntil(self.registration.showNotification(data.title || "Finance Pal", options));
});

self.addEventListener("message", (event) => {
  if (!isAllowedClientOrigin(event, self.location.origin)) return;

  const msg = event.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (msg.type === "SHOW_LOCAL_NOTIFICATION" && msg.payload) {
    const payload = msg.payload;
    const title = payload.title || "Finance Pal";
    const normalizedPayload = {
      ...payload,
      url: resolveSafeSameOriginUrl(payload.url, self.location.origin),
    };
    const options = buildNotificationOptions(normalizedPayload);
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const urlToOpen = resolveSafeSameOriginUrl(
    event.notification.data?.url,
    self.location.origin
  );

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (isSameOriginClientUrl(client.url, self.location.origin) && "focus" in client) {
          if ("navigate" in client) {
            client.navigate(urlToOpen);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (!isCacheableSameOriginRequest(request, url, self.location.origin)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }

  const isCacheFirst =
    url.pathname.startsWith("/assets/") || APP_SHELL_URLS.includes(url.pathname);

  if (!isCacheFirst) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request).then((response) => {
        if (response.ok && response.type === "basic") {
          const responseToCache = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, responseToCache));
        }
        return response;
      });
    })
  );
});
