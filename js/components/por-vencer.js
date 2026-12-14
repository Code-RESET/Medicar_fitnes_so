// ============================================================
// components/por-vencer.js — recordatorio de gastos fijos (v16)
//
// Muestra en Inicio los gastos PENDIENTES que ya vencieron o vencen en
// los próximos DIAS_AVISO_VENCIMIENTO días (renta, luz, agua…). Los
// gastos fijos se crean cada mes con "Duplicar mes anterior" y entran
// como Pendientes, así que este aviso los recuerda hasta marcarlos Pagado.
// Es un aviso dentro de la app (no notificación al celular).
// ============================================================

import { DIAS_AVISO_VENCIMIENTO } from "../config.js";
import { daysUntil, formatCurrency } from "../utils/format.js";
import { icon } from "../utils/icons.js";

export function pintarPorVencer(el, egresos) {
  const avisos = egresos
    .filter((r) => r.estado !== "Pagado")
    .map((r) => ({ r, dias: daysUntil(r.fechaVencimiento) }))
    .filter((x) => x.dias !== null && x.dias <= DIAS_AVISO_VENCIMIENTO)
    .sort((a, b) => a.dias - b.dias);

  if (!avisos.length) {
    el.hidden = true;
    el.innerHTML = "";
    return;
  }
  el.hidden = false;
  el.innerHTML = `
    <h3>${icon("bell")} Por pagar pronto</h3>
    <ul class="vence-lista">
      ${avisos
        .map(({ r, dias }) => {
          const texto = dias < 0 ? `venció hace ${-dias} día${dias === -1 ? "" : "s"}` : dias === 0 ? "vence hoy" : `vence en ${dias} día${dias === 1 ? "" : "s"}`;
          return `<li class="${dias < 0 ? "vencido" : ""}"><a href="#/egresos"><span>${escapeHtml(r.gasto)}</span><span>${formatCurrency(r.monto)}</span><small>${texto}</small></a></li>`;
        })
        .join("")}
    </ul>`;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
