// ============================================================
// router.js
// Router simple por hash (#/ruta). No recarga la página.
// Cada módulo nuevo del proyecto se registra en MODULES abajo:
// eso es lo único que hay que tocar para agregar una sección.
// ============================================================

import { renderDashboard } from "./modules/dashboard.js";
import { renderGastos } from "./modules/gastos.js";
import { renderMisGastos } from "./modules/mis-gastos.js";
import { renderCatalogos } from "./modules/catalogos.js";
import { reportarError } from "./utils/errores.js";

// path      -> texto después del # en la URL
// label     -> texto del menú
// render    -> función (container, sesion) que pinta la vista
// soloAdmin -> si es true, el menú no lo muestra a socios normales.
//              OJO: esto es solo visual; la protección real está
//              en firestore.rules.
const MODULES = [
  { path: "dashboard", label: "Inicio", render: renderDashboard },
  { path: "gastos", label: "Gastos", render: renderGastos },
  { path: "mis-gastos", label: "Mis gastos", render: renderMisGastos },
  { path: "catalogos", label: "Catálogos", render: renderCatalogos, soloAdmin: true },
  // Pendientes por respuesta de Efrén: comparativa vs participación (duda 4),
  // saldos entre socios (duda 3).
];

const nav = document.getElementById("app-nav");
const content = document.getElementById("app-content");

// sesion = { user, perfil } ; perfil es el documento /socios/{uid}
let sesion = null;
let escuchando = false;

function modulosVisibles() {
  const esAdmin = sesion?.perfil?.rol === "admin";
  return MODULES.filter((m) => !m.soloAdmin || esAdmin);
}

function buildNav() {
  nav.innerHTML = modulosVisibles().map(
    (m) => `<a href="#/${m.path}" data-path="${m.path}">${m.label}</a>`
  ).join("");
}

function setActiveLink(path) {
  nav.querySelectorAll("a").forEach((a) => {
    a.classList.toggle("active", a.dataset.path === path);
  });
}

async function renderRoute() {
  if (!sesion) return;
  const visibles = modulosVisibles();
  const path = location.hash.replace("#/", "") || visibles[0]?.path;
  const mod = visibles.find((m) => m.path === path) || visibles[0];
  if (!mod) return;

  setActiveLink(mod.path);
  // Cada vista se pinta en un <div> nuevo. Si el usuario cambia de sección
  // antes de que la anterior termine de cargar, la anterior escribe en un
  // div que ya no está en pantalla y no "pisa" la vista nueva.
  const vista = document.createElement("div");
  vista.innerHTML = `<div class="cargando">Cargando…</div>`;
  content.replaceChildren(vista);
  try {
    await mod.render(vista, sesion);
  } catch (err) {
    if (vista.isConnected) vista.innerHTML = `<p class="error-text">No se pudo cargar esta sección.</p>`;
    reportarError(err, `router.${mod.path}`);
  }
}

export function initRouter(user, perfil) {
  sesion = { user, perfil };
  buildNav();
  if (!escuchando) {
    window.addEventListener("hashchange", renderRoute);
    escuchando = true; // evita registrar el listener dos veces al re-loguear
  }
  renderRoute();
}

export function stopRouter() {
  sesion = null;
  content.innerHTML = "";
}
