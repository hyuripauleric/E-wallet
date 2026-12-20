/* Wallet service worker
   - The app opens offline: index.html, icons, manifest, the Excel library and fonts are cached.
   - index.html is fetched from the network first, so a new version shows up right away; the cache is only the offline fallback.
   - Exchange rates, stock/crypto prices and your cloud data are never cached, so numbers are never stale.
   When you change the app, nothing needs bumping: index.html updates itself. Only change VERSION if you add or rename cached files. */
var VERSION = "wallet-v1";
var CORE = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "apple-touch-icon.png"];
/* outside files that are safe to keep: the Excel library and the Google Fonts */
var KEEP_HOSTS = ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      /* one by one, so a missing icon never blocks the install */
      return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function put(req, res) {
  /* keep good answers (and the opaque ones script/font tags get from other sites) */
  if (res && (res.ok || res.type === "opaque")) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }).catch(function () {}); }
  return res;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (x) { return; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  var same = url.origin === self.location.origin;

  /* other sites: only the allow-listed libraries and fonts; prices, rates and cloud data go straight to the network */
  if (!same) {
    if (KEEP_HOSTS.indexOf(url.hostname) < 0) return;
    e.respondWith(
      caches.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) { return put(req, res); }).catch(function () { return hit; });
        return hit || net;
      })
    );
    return;
  }

  /* the app page: network first, cache when offline */
  if (req.mode === "navigate" || req.destination === "document") {
    e.respondWith(
      fetch(req).then(function (res) { return put(new Request("index.html"), put(req, res)); }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("index.html") || caches.match("./"); });
      })
    );
    return;
  }

  /* icons, manifest and other own files: show the cached copy now, refresh it in the background */
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) { return put(req, res); }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
