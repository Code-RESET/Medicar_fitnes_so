// ============================================================
// components/ficha-cierre.js — ficha "Cierre del mes" en Reportes (v16)
//
// Botón para "congelar" el mes visible (ver data/cierres.js) o para
// reabrirlo si hay que corregir algo. Pide confirmación porque afecta
// a todos los socios, y ambas acciones quedan en el Historial.
// ============================================================

import { appState, onStateChange } from "../state.js";
import { formatDate, monthLabel } from "../utils/format.js";
import { icon } from "../utils/icons.js";
import { reportError } from "../utils/errors.js";
import { showToast } from "../utils/toast.js";

export function montarFichaCierre(el, repo) {
  let mes = null;
  let unsub = null;
  let cierre = null;
  let ocupado = false;

  function pintar() {
    const nombreMes = monthLabel(mes);
    el.innerHTML = `
      <div class="report-head"><div class="report-icon">${icon("lock")}</div><h3>Cierre del mes</h3></div>
      ${cierre
        ? `<p class="text-dim"><strong>${nombreMes}</strong> está cerrado${cierre.cerradoPorNombre ? ` por ${escapeHtml(cierre.cerradoPorNombre)}` : ""}${cierre.cerradoEn ? ` el ${formatDate(cierre.cerradoEn)}` : ""}. Nadie puede agregar, editar ni borrar gastos de ese mes.</p>
           <button type="button" class="btn btn-secondary btn-block" data-accion="reabrir">${icon("lock")} Reabrir ${nombreMes}</button>`
        : `<p class="text-dim">Cuando los socios revisen y estén de acuerdo con <strong>${nombreMes}</strong>, ciérrenlo: ya nadie podrá cambiarlo sin reabrirlo (y eso queda en el Historial).</p>
           <button type="button" class="btn btn-primary btn-block" data-accion="cerrar">${icon("lock")} Cerrar ${nombreMes}</button>`}`;
  }

  el.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-accion]");
    if (!btn || ocupado) return;
    const cerrar = btn.dataset.accion === "cerrar";
    // v17: cerrar/reabrir es un acuerdo entre socios; se hace con internet
    // para que todos lo vean al momento (no se deja "en cola").
    if (!navigator.onLine) {
      showToast(`Necesitas internet para ${cerrar ? "cerrar" : "reabrir"} el mes.`, "error");
      return;
    }
    const pregunta = cerrar
      ? `¿Cerrar ${monthLabel(mes)}? Nadie podrá agregar, editar ni borrar gastos de ese mes hasta que alguien lo reabra.`
      : `¿Reabrir ${monthLabel(mes)}? Se podrá volver a editar. Quedará registrado en el Historial.`;
    if (!confirm(pregunta)) return;
    ocupado = true;
    btn.disabled = true;
    try {
      if (cerrar) await repo.cerrarMes(mes);
      else await repo.reabrirMes(mes);
      showToast(cerrar ? "Mes cerrado" : "Mes reabierto", "success");
    } catch (err) {
      reportError(err, cerrar ? "cierre.cerrar" : "cierre.reabrir", "No se pudo completar. Intenta de nuevo.");
    } finally {
      ocupado = false;
      btn.disabled = false;
    }
  });

  function sync() {
    if (appState.activeMonth === mes) return;
    mes = appState.activeMonth;
    cierre = null;
    pintar();
    if (unsub) unsub();
    unsub = repo.escucharCierre(mes, (c) => { cierre = c; pintar(); });
  }

  sync();
  const off = onStateChange(sync);
  return () => {
    off();
    if (unsub) unsub();
  };
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
