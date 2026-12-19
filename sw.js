const SHELL_CACHE = "fasal-panna-shell-v13.0";
const DATA_CACHE  = "fasal-panna-data-v13.0";

const CORE_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./css/main.css",
  "./js/weather.js",
  "./js/data-loader.js",
  "./js/qr-share.js",
  "./js/app.js",
  "./data/states/registry.json",
  "./data/crops/catalog.json",
  "./data/states/RJ.json",
  "./data/crops/mustard.json",
  "./data/crops/wheat.json",
  "./data/crops/gram.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(CORE_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== SHELL_CACHE && k !== DATA_CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* Network-first with offline cache fallback for Open-Meteo weather & modular /data/ JSONs */
  if (url.hostname.includes("open-meteo.com") || url.pathname.includes("/data/")) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async cache => {
        try {
          const net = await fetch(req);
          if (net && net.ok) cache.put(req, net.clone());
          return net;
        } catch (err) {
          const hit = await cache.match(req, { ignoreSearch: false });
          return hit || (await caches.match(req, { ignoreSearch: true })) || Response.error();
        }
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  /* Cache-first for field photos in ./assets/, Stale-while-revalidate for App Shell */
  if (/\.(webp|jpe?g|png|svg)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async cache => {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        try {
          const net = await fetch(req);
          if (net && net.ok) cache.put(req, net.clone());
          return net;
        } catch (e) { return Response.error(); }
      })
    );
  } else {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async cache => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const fresh = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached || cache.match("./index.html"));
        return cached || fresh;
      })
    );
  }
});
