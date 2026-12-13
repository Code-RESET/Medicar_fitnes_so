// ============================================================
// service-worker.js
// Cache básico de los archivos estáticos del shell (cache-first).
// Al agregar módulos nuevos, súmalos a CORE_ASSETS si quieres que
// funcionen offline. Subir CACHE_VERSION cada vez que cambies
// archivos base para forzar actualización en los teléfonos.
// ============================================================

const CACHE_VERSION = "medicar-gastos-v0.2.3";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/router.js",
  "./js/auth.js",
  "./js/firebase-config.js",
  "./js/version.js",
  "./js/utils/errores.js",
  "./js/utils/html.js",
  "./js/utils/dinero.js",
  "./js/utils/fechas.js",
  "./js/utils/agrupar.js",
  "./js/utils/red.js",
  "./js/data/socios.js",
  "./js/data/catalogos.js",
  "./js/data/gastos.js",
  "./js/modules/dashboard.js",
  "./js/modules/gastos.js",
  "./js/modules/mis-gastos.js",
  "./js/modules/catalogos.js",
  "./assets/logo.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    // cache: "reload" salta la caché HTTP del navegador (GitHub Pages manda
    // max-age=600): sin esto, la versión nueva podía guardarse con JS viejos.
    caches.open(CACHE_VERSION).then((cache) =>
      cache.addAll(CORE_ASSETS.map((u) => new Request(u, { cache: "reload" }))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // Solo se atienden GET del propio sitio. Firebase, Google y el SDK de gstatic
  // van directo a la red. (Antes se filtraba por la palabra "firebase" en la URL
  // y eso dejaba fuera de la caché a js/firebase-config.js: la app no abría sin red.)
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
