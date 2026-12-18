// ============================================================
// components/estado-red.js — indicador "Sin conexión / por subir" (v17)
//
// Una pastilla fija arriba de la pantalla:
//   · sin red, nada pendiente  → "Sin conexión · puedes seguir capturando"
//   · sin red, con pendientes → "Sin conexión · 2 cambios por subir"
//   · con red, con pendientes → "Subiendo 2 cambios…"
//   · con red, nada pendiente → no se ve
// navigator.onLine dice si el teléfono tiene red; el número de
// pendientes viene de data/cola-offline.js.
// ============================================================

import { porSubir, alCambiarPorSubir } from "../data/cola-offline.js";
import { icon } from "../utils/icons.js";

let el = null;

function pintar() {
  if (!el) return;
  const n = porSubir();
  const enLinea = navigator.onLine;
  const cambios = `${n} cambio${n === 1 ? "" : "s"}`;
  if (enLinea && n === 0) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.classList.toggle("subiendo", enLinea);
  el.innerHTML = enLinea
    ? `${icon("refresh")}<span>Subiendo ${cambios}…</span>`
    : `${icon("cloudOff")}<span>Sin conexión · ${n ? `${cambios} por subir` : "puedes seguir capturando"}</span>`;
}

export function montarEstadoRed() {
  if (el) return;
  el = document.createElement("div");
  el.id = "estado-red";
  el.className = "estado-red";
  el.setAttribute("role", "status");
  el.hidden = true;
  document.body.appendChild(el);
  window.addEventListener("online", pintar);
  window.addEventListener("offline", pintar);
  alCambiarPorSubir(pintar);
  pintar();
}
