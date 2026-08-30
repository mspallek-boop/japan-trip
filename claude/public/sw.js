/**
 * Minimaler Service Worker ohne Build-Abhängigkeit.
 *
 * Strategie:
 * - Navigations-Requests: Network-First mit Cache-Fallback (App-Shell).
 * - Statische Assets: Stale-While-Revalidate.
 * - Fremde Hosts (z. B. Google Maps): nie cachen.
 *
 * Kartentiles werden nicht gecacht, weil die Karte ohne Tile-Server arbeitet.
 */

const VERSION = "japan-v1";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) =>
      c.addAll(["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/fonts/inter-var.woff2",
      "/icons/heute.png", "/icons/reise.png", "/icons/karte.png",
      "/icons/orte.png", "/icons/mehr.png"]).catch(() => {}),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put("/index.html", copy));
          return res;
        })
        .catch(() => caches.match("/index.html").then((r) => r || Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          // Der SPA-Fallback liefert für fehlende Dateien index.html aus.
          // Solche Antworten dürfen niemals als Asset gecacht werden, sonst
          // bleibt der Fehler nach dem nächsten Deploy dauerhaft hängen.
          const type = res.headers.get("content-type") || "";
          const isFallback =
            request.destination === "script" && type.includes("text/html");
          if (res.ok && !isFallback) {
            const copy = res.clone();
            caches.open(ASSETS).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
