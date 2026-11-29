// Darts service worker: alles offline beschikbaar, nieuwe versie wordt op de achtergrond opgehaald.
// Verhoog CACHE bij elke wijziging aan een bestand in deze map, anders halen telefoons de update niet op.
const CACHE = "darts-v1";
const FILES = ["./", "./index.html", "./style.css", "./logic.js", "./app.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./barlow-condensed-latin-600-normal.woff2", "./barlow-condensed-latin-700-normal.woff2", "./barlow-condensed-latin-800-normal.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// Alleen de eigen oude caches weggooien: Jackpot en de Bierspelbijbel delen dezelfde site en hebben hun eigen caches.
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("darts-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Netwerk eerst voor de eigen bestanden (zodat een update meteen binnenkomt), cache als fallback.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
