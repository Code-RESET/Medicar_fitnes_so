// ============================================================
// service-worker.js
// Cache básico del shell estático (cache-first). Firebase/Google
// y Chart.js (CDN) siempre van a red directa: son SDKs que deben
// estar al día y no tiene sentido cachearlos aquí.
//
// Sube CACHE_VERSION cada vez que cambies archivos base (css/js
// del shell) para forzar la actualización en los teléfonos ya
// instalados.
// ============================================================

const CACHE_VERSION = "medicar-socios-v17-1";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/tokens.css",
  "./css/base.css",
  "./css/components.css",
  "./css/landing.css",
  "./css/login.css",
  "./css/app.css",
  "./css/dashboard.css",
  "./css/tables.css",
  "./js/app.js",
  "./js/auth.js",
  "./js/router.js",
  "./js/state.js",
  "./js/firebase-config.js",
  "./js/data/firestore-repo.js",
  "./js/utils/format.js",
  "./js/utils/icons.js",
  "./js/utils/modal.js",
  "./js/utils/toast.js",
  "./js/utils/xlsx-export.js",
  "./js/utils/theme.js",
  "./js/utils/version.js",
  "./js/utils/errors.js",
  "./js/utils/image.js",
  "./js/modules/dashboard.js",
  "./js/modules/ingresos.js",
  "./js/modules/egresos.js",
  "./js/modules/reportes.js",
  "./js/modules/historial.js",
  "./js/config.js",
  "./js/utils/month-sub.js",
  "./js/utils/paginar.js",
  "./js/logic/liquidacion.js",
  "./js/data/historial.js",
  "./js/data/cierres.js",
  "./js/components/deudas.js",
  "./js/components/por-vencer.js",
  "./js/components/aviso-cierre.js",
  "./js/components/ficha-cierre.js",
  "./js/components/estado-red.js",
  "./js/data/cola-offline.js",
  "./assets/logo-mark.png",
  "./assets/code-reset-badge.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/favicon-32.png",
];

// v17: para abrir la app SIN señal también hacen falta los SDK de
// Firebase, Chart.js y SheetJS. Son URLs con versión fija (10.12.2,
// 4.4.4, 0.18.5): su contenido nunca cambia, así que se guardan la
// primera vez que se descargan (cache-first). Lo demás de Google
// (Firestore, Auth: googleapis.com) va SIEMPRE directo a la red.
const CDN_FIJO = [
  "https://www.gstatic.com/firebasejs/10.12.2/",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.4/",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/",
];
const CACHE_CDN = "medicar-cdn-v1";
// Se descargan al instalar: en la PRIMERA visita la página carga estos
// archivos antes de que el service worker tome el control, así que sin
// esto no quedarían guardados hasta la segunda visita con señal.
const CDN_PRECACHE = [
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js",
  "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS)),
      // Si un CDN falla, la instalación NO se cae: se guardará al usarse.
      caches.open(CACHE_CDN).then((cache) =>
        Promise.allSettled(CDN_PRECACHE.map(async (url) => {
          if (await cache.match(url)) return;
          const res = await fetch(url, { mode: "cors" });
          if (res.ok) await cache.put(url, res);
        }))
      ),
    ])
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION && k !== CACHE_CDN).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});



self.addEventListener("fetch", (event) => {
  const url = event.request.url;
  if (event.request.method !== "GET") return;

  if (CDN_FIJO.some((p) => url.startsWith(p))) {
    event.respondWith(
      caches.open(CACHE_CDN).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const res = await fetch(event.request);
        if (res.ok || res.type === "opaque") cache.put(event.request, res.clone());
        return res;
      })
    );
    return;
  }
  // Firebase/Google (datos y login): siempre red directa.
  if (url.includes("firebase") || url.includes("googleapis") || url.includes("gstatic") || url.includes("jsdelivr")) {
    return;
  }

  // Al abrir la app (navegación) se ignora ?emulador=1 u otros parámetros.
  const opciones = event.request.mode === "navigate" ? { ignoreSearch: true } : undefined;
  event.respondWith(
    caches.match(event.request, opciones).then((cached) => cached || fetch(event.request))
  );
});
