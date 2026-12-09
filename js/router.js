// ============================================================
// router.js
// Router por hash (#/ruta). No recarga la página.
//
// Para agregar un módulo nuevo:
//   1. Copiar js/modules/dashboard.js y renombrar.
//   2. Escribir su render(container, ctx) -> función de limpieza opcional.
//   3. Registrarlo aquí, en MODULES.
// ============================================================

import { renderDashboard } from "./modules/dashboard.js";
import { renderGastos } from "./modules/gastos.js";
import { renderMisGastos } from "./modules/mis-gastos.js";
import { renderComparativa } from "./modules/comparativa.js";
import { renderIngresos } from "./modules/ingresos.js";
import { renderSaldos } from "./modules/saldos.js";
import { renderProveedores } from "./modules/proveedores.js";
import { renderCategorias } from "./modules/categorias.js";
import { renderReportes } from "./modules/reportes.js";
import { renderBitacora } from "./modules/bitacora.js";
import { renderAjustes } from "./modules/ajustes.js";
import { renderMas } from "./modules/mas.js";
import { icon } from "./utils/icons.js";
import { esAdmin } from "./core/permisos.js";
import { reportarError } from "./core/errores.js";

// path      -> texto después del # en la URL
// label     -> texto del menú
// icon      -> nombre en utils/icons.js
// render    -> (container, ctx) => void | (() => void)
// tab       -> aparece en la barra inferior del celular (máx. 4 + "Más")
// adminOnly -> solo se muestra al administrador. OJO: esto solo
//              oculta el menú; la protección real está en firestore.rules.
// mobileOnly-> solo en la barra inferior (no en el menú lateral de PC)
const MODULES = [
  { path: "dashboard", label: "Inicio", icon: "dashboard", render: renderDashboard, tab: true },
  { path: "gastos", label: "Gastos", icon: "expense", render: renderGastos, tab: true },
  { path: "mis-gastos", label: "Mis gastos", icon: "user", render: renderMisGastos, tab: true },
  { path: "comparativa", label: "Socios", icon: "users", render: renderComparativa, tab: true },
  { path: "ingresos", label: "Ingresos", icon: "income", render: renderIngresos },
  { path: "saldos", label: "Saldos", icon: "swap", render: renderSaldos },
  { path: "proveedores", label: "Proveedores", icon: "truck", render: renderProveedores },
  { path: "categorias", label: "Categorías", icon: "tag", render: renderCategorias, adminOnly: true },
  { path: "reportes", label: "Reportes", icon: "file", render: renderReportes, adminOnly: true },
  { path: "bitacora", label: "Bitácora", icon: "list", render: renderBitacora, adminOnly: true },
  { path: "ajustes", label: "Ajustes", icon: "settings", render: renderAjustes, adminOnly: true },
  { path: "mas", label: "Más", icon: "grid", render: renderMas, tab: true, mobileOnly: true },
];

const content = document.getElementById("app-content");
const sidebarNav = document.getElementById("sidebar-nav");
const tabbarNav = document.getElementById("tabbar-nav");

let ctx = null;
let visibles = [];
let cleanupCurrent = null;

function navLink(m) {
  return `<a href="#/${m.path}" data-path="${m.path}">${icon(m.icon)}<span>${m.label}</span></a>`;
}

function buildNav() {
  sidebarNav.innerHTML = visibles.filter((m) => !m.mobileOnly).map(navLink).join("");
  tabbarNav.innerHTML = visibles.filter((m) => m.tab).map(navLink).join("");
}

function setActiveLink(mod) {
  // En el celular, un módulo que no tiene pestaña propia ilumina "Más".
  const tabPath = mod.tab ? mod.path : "mas";
  sidebarNav.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.path === mod.path));
  tabbarNav.querySelectorAll("a").forEach((a) => a.classList.toggle("active", a.dataset.path === tabPath));
}

function renderRoute() {
  const path = location.hash.replace("#/", "");
  const mod = visibles.find((m) => m.path === path);

  // Ruta inexistente o sin permiso (ej. un socio escribe #/bitacora a
  // mano): se manda a Inicio. Solo es comodidad de la interfaz.
  if (!mod) {
    location.replace(`#/${visibles[0].path}`);
    return;
  }

  setActiveLink(mod);

  if (typeof cleanupCurrent === "function") {
    try {
      cleanupCurrent();
    } catch (err) {
      reportarError(err, `cleanup:${mod.path}`, { avisar: false });
    }
  }
  cleanupCurrent = null;

  content.classList.remove("view-enter");
  content.innerHTML = "";
  void content.offsetWidth; // reinicia la animación de entrada
  content.classList.add("view-enter");

  // Si un módulo truena al pintarse, en vez de dejar la pantalla en
  // blanco (error silencioso) se muestra un aviso y se registra.
  try {
    cleanupCurrent = mod.render(content, ctx) || null;
  } catch (err) {
    reportarError(err, `render:${mod.path}`);
    content.innerHTML = `
      <div class="empty-state card">
        ${icon("alert")}
        <h3>No se pudo abrir esta sección</h3>
        <p>El error quedó registrado. Intenta de nuevo o avisa al administrador.</p>
      </div>`;
  }

  // .view-enter deja un transform aplicado; con transform activo, los
  // hijos position:fixed (ej. el botón flotante +) se fijan al
  // contenido y no a la pantalla. Se quita al terminar (bug de la v1).
  content.addEventListener("animationend", () => content.classList.remove("view-enter"), { once: true });
}

// routerCtx = { user, perfil }
export function initRouter(routerCtx) {
  const admin = esAdmin(routerCtx.perfil);
  visibles = MODULES.filter((m) => !m.adminOnly || admin);
  ctx = { ...routerCtx, modules: visibles };
  buildNav();
  window.addEventListener("hashchange", renderRoute);
  renderRoute();
}

export function stopRouter() {
  window.removeEventListener("hashchange", renderRoute);
  if (typeof cleanupCurrent === "function") cleanupCurrent();
  cleanupCurrent = null;
  content.innerHTML = "";
}
