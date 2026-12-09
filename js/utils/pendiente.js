// ============================================================
// utils/pendiente.js
// Vista provisional para los módulos que todavía no se construyen.
// Muestra qué hará el módulo y en qué fase llega, para que el
// cliente y Angel vean la app completa desde la fase 1 (y no una
// pantalla en blanco que parezca error).
// ============================================================

import { icon } from "./icons.js";
import { escapeHTML } from "./html.js";

export function renderPendiente(container, { titulo, icono, fase, descripcion, puntos = [] }) {
  container.innerHTML = `
    <div class="view-header">
      <h2 class="view-title">${escapeHTML(titulo)}</h2>
      <span class="badge badge-neutral">Fase ${fase}</span>
    </div>
    <div class="pendiente-card card fade-in-up">
      <div class="pendiente-icon">${icon(icono)}</div>
      <h3>En construcción</h3>
      <p>${escapeHTML(descripcion)}</p>
      ${
        puntos.length
          ? `<ul class="pendiente-lista">${puntos.map((p) => `<li>${icon("check")}<span>${escapeHTML(p)}</span></li>`).join("")}</ul>`
          : ""
      }
    </div>
  `;
}
