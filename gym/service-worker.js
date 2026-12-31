// Pages: newest first, saved copy when offline. Files with a hash in the name: saved copy first.
const CACHE = "gym-app-1";
const ROOT = new URL("./", self.location).pathname;
const PAGES = ["", "services/", "memberships/", "schedule/", "about/", "contact/", "member/", "desk/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PAGES.map((page) => ROOT + page)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("gym-app-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(ROOT)) return;

  const fromNetwork = () =>
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    });

  if (url.pathname.includes("/_next/static/")) {
    event.respondWith(caches.match(request).then((saved) => saved || fromNetwork()));
  } else {
    event.respondWith(
      fromNetwork().catch(async () => (await caches.match(request)) || (request.mode === "navigate" && (await caches.match(ROOT))) || Response.error()),
    );
  }
});
