// ============================================================
// service-worker.js
// Cache del shell estático (cache-first). Firebase/Google y CDNs
// siempre van a red directa: los datos nunca se sirven de caché.
//
// Sube CACHE_VERSION (y APP_VERSION en js/utils/version.js) cada
// vez que cambies cualquier archivo de esta lista, para que los
// teléfonos con la PWA instalada jalen la versión nueva.
// Al agregar un módulo nuevo, agrégalo también a CORE_ASSETS.
// ============================================================

const CACHE_VERSION = "medicar-socios-v0.1.0";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/app.css",
  "./css/base.css",
  "./css/components.css",
  "./css/dashboard.css",
  "./css/landing.css",
  "./css/login.css",
  "./css/socios.css",
  "./css/tables.css",
  "./css/tokens.css",
  "./js/app.js",
  "./js/auth.js",
  "./js/firebase-config.js",
  "./js/router.js",
  "./js/state.js",
  "./js/modules/ajustes.js",
  "./js/modules/bitacora.js",
  "./js/modules/categorias.js",
  "./js/modules/comparativa.js",
  "./js/modules/dashboard.js",
  "./js/modules/gastos.js",
  "./js/modules/ingresos.js",
  "./js/modules/mas.js",
  "./js/modules/mis-gastos.js",
  "./js/modules/proveedores.js",
  "./js/modules/reportes.js",
  "./js/modules/saldos.js",
  "./js/data/perfil.js",
  "./js/core/errores.js",
  "./js/core/permisos.js",
  "./js/core/sesion.js",
  "./js/utils/format.js",
  "./js/utils/html.js",
  "./js/utils/icons.js",
  "./js/utils/modal.js",
  "./js/utils/pendiente.js",
  "./js/utils/socio-ui.js",
  "./js/utils/theme.js",
  "./js/utils/toast.js",
  "./js/utils/version.js",
  "./assets/apple-touch-icon.png",
  "./assets/code-reset-badge.png",
  "./assets/favicon-32.png",
  "./assets/icon-192.png",
  "./assets/icon-512-maskable.png",
  "./assets/icon-512.png",
  "./assets/logo-mark.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      // Solo borra cachés de ESTA app: en github.io varias apps de
      // Code-Reset comparten dominio y no hay que tocar las ajenas.
      Promise.all(
        keys
          .filter((k) => k.startsWith("medicar-socios-") && k !== CACHE_VERSION)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Solo se cachea lo de este mismo sitio; todo lo externo
  // (Firebase, Google, CDNs) va directo a la red.
  if (url.origin !== self.location.origin) return;

  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
