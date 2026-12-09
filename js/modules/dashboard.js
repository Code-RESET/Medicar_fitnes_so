// ============================================================
// modules/dashboard.js — Inicio
// PLANTILLA de módulo: para una sección nueva, copiar este archivo,
// renombrar la función y registrarla en MODULES de js/router.js.
//
// Fase 1: saludo + identidad del socio. Las métricas (gasto por
// socio, pagado vs pendiente, mes a mes) llegan en la fase 4.
// ============================================================

import { icon } from "../utils/icons.js";
import { escapeHTML } from "../utils/html.js";
import { avatarHTML } from "../utils/socio-ui.js";
import { esAdmin } from "../core/permisos.js";
import { renderPendiente } from "../utils/pendiente.js";

export function renderDashboard(container, ctx) {
  const { perfil } = ctx;
  const nombreCorto = escapeHTML((perfil.nombre || "").split(" ")[0] || "socio");

  container.innerHTML = `
    <div class="saludo card-solid fade-in-up">
      ${avatarHTML(perfil, { tam: 48 })}
      <div>
        <h2>Hola, ${nombreCorto}</h2>
        <p class="text-dim">
          ${esAdmin(perfil) ? `${icon("shield")} Administrador` : `${icon("user")} Socio`}
          ${Number.isFinite(perfil.participacionPct) ? ` · Participación ${perfil.participacionPct}%` : ""}
        </p>
      </div>
    </div>
    <div id="dash-pendiente"></div>
  `;

  renderPendiente(container.querySelector("#dash-pendiente"), {
    titulo: "Resumen del negocio",
    icono: "dashboard",
    fase: 4,
    descripcion: "Aquí verás las métricas del consultorio y de cada socio.",
    puntos: [
      "Gasto total del mes y por socio",
      "Pagado vs pendiente",
      "Ingresos y balance",
      "Comparativa mes contra mes",
      "Top categorías",
    ],
  });
}
