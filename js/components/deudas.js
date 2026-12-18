// ============================================================
// components/deudas.js — tarjeta "¿Quién le debe a quién?" (v16)
// Solo dibuja; el cálculo vive en logic/liquidacion.js.
// ============================================================

import { calcularLiquidacion } from "../logic/liquidacion.js";
import { formatCurrency } from "../utils/format.js";
import { icon } from "../utils/icons.js";

export function pintarDeudas(el, egresosMes, socios) {
  const liq = calcularLiquidacion(egresosMes, socios);

  if (liq.total === 0) {
    el.innerHTML = `<p class="socio-sub">Este mes ningún socio ha pagado gastos de su bolsa. Lo que pagó la caja no se reparte.</p>`;
    return;
  }

  const filas = liq.filas
    .map((f) => {
      const estado = f.saldo > 0.004 ? `<span class="deuda-pos">le deben ${formatCurrency(f.saldo)}</span>`
        : f.saldo < -0.004 ? `<span class="deuda-neg">debe ${formatCurrency(-f.saldo)}</span>`
        : `<span class="deuda-ok">a mano</span>`;
      return `<div class="deuda-fila"><span>${escapeHtml(f.nombre)}</span><span>puso ${formatCurrency(f.aporto)}</span>${estado}</div>`;
    })
    .join("");

  const pagos = liq.transferencias.length
    ? liq.transferencias
        .map((t) => `<li>${icon("arrowRight")} <strong>${escapeHtml(t.de)}</strong> le paga <strong>${formatCurrency(t.monto)}</strong> a <strong>${escapeHtml(t.a)}</strong></li>`)
        .join("")
    : `<li>Todos pusieron lo mismo: nadie le debe a nadie.</li>`;

  el.innerHTML = `
    <p class="socio-sub">Gastos pagados de su bolsa: ${formatCurrency(liq.total)}. En partes iguales le toca ${formatCurrency(liq.cuota)} a cada uno.</p>
    <div class="deuda-tabla">${filas}</div>
    <h4 class="deuda-titulo">Para quedar a mano:</h4>
    <ul class="deuda-pagos">${pagos}</ul>`;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
