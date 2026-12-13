// ============================================================
// modules/reportes.js — pestaña "Reportes" (v13)
// Fichas para descargar Excel:
//   1. Reporte del mes (resumen + ingresos + gastos + por socio)
//   2. Gastos por socio (lo que pagó una persona en el mes)
//   3. Respaldo completo (todo el historial, como en Medicar v1)
// Cada ficha muestra antes las cifras que va a llevar el Excel, para
// que el socio sepa qué descarga sin tener que abrir el archivo.
// ============================================================

import { formatCurrency, monthKey, monthLabel, shiftMonthKey } from "../utils/format.js";
import { icon } from "../utils/icons.js";
import { appState, setActiveMonth, onStateChange } from "../state.js";
import { downloadBackup, downloadMonthReport } from "../utils/xlsx-export.js";

export function renderReportes(container, ctx) {
  const { repo } = ctx;
  let ingresos = [];
  let egresos = [];
  let pagador = appState.user?.uid || "caja";
  let busy = false;

  container.innerHTML = `
    <div class="view-header">
      <h2 class="view-title">Reportes</h2>
      <div class="month-filter">
        <button type="button" id="rep-prev-month" aria-label="Mes anterior">${icon("chevronLeft")}</button>
        <span id="rep-month-label"></span>
        <button type="button" id="rep-next-month" aria-label="Mes siguiente">${icon("chevronRight")}</button>
      </div>
    </div>

    <div class="report-list">
      <div class="card report-card">
        <div class="report-body">
          <div class="report-head"><div class="report-icon">${icon("sheet")}</div><h3>Reporte del mes</h3></div>
          <p class="text-dim">Resumen, ingresos, gastos y cuánto puso cada socio.</p>
          <div class="report-figures" id="rep-mes-figs"></div>
          <button type="button" class="btn btn-primary btn-block" id="rep-mes-btn">${icon("download")} Descargar Excel del mes</button>
        </div>
      </div>

      <div class="card report-card">
        <div class="report-body">
          <div class="report-head"><div class="report-icon">${icon("users")}</div><h3>Gastos por socio</h3></div>
          <p class="text-dim">Lo que pagó una persona en el mes (gastos marcados como Pagado), con y sin comprobante.</p>
          <div class="chip-group" id="rep-pagador"></div>
          <div class="report-figures" id="rep-socio-figs"></div>
          <button type="button" class="btn btn-primary btn-block" id="rep-socio-btn">${icon("download")} Descargar Excel</button>
        </div>
      </div>

      <div class="card report-card">
        <div class="report-body">
          <div class="report-head"><div class="report-icon">${icon("shield")}</div><h3>Respaldo completo</h3></div>
          <p class="text-dim">Todo el historial de todos los meses. Guárdalo de vez en cuando.</p>
          <button type="button" class="btn btn-secondary btn-block" id="rep-backup-btn">${icon("download")} Descargar respaldo</button>
        </div>
      </div>
    </div>
  `;

  const $ = (sel) => container.querySelector(sel);
  const pagadorEl = $("#rep-pagador");
  const opciones = [...repo.socios().map((s) => ({ value: s.uid, label: s.nombre })), { value: "caja", label: "Caja del negocio" }];

  function figura(label, value, cls = "") {
    return `<div class="report-fig ${cls}"><span>${label}</span><strong>${value}</strong></div>`;
  }

  function paint() {
    const month = appState.activeMonth;
    $("#rep-month-label").textContent = monthLabel(month);
    const ingMes = ingresos.filter((r) => monthKey(r.fechaPercepcion) === month);
    const egMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === month);
    const tIng = sum(ingMes);
    const tEg = sum(egMes);

    $("#rep-mes-figs").innerHTML =
      figura("Ingresos", formatCurrency(tIng)) +
      figura("Gastos", formatCurrency(tEg)) +
      figura("Balance", formatCurrency(tIng - tEg), tIng - tEg >= 0 ? "pos" : "neg");

    pagadorEl.innerHTML = opciones
      .map((o) => `<button type="button" class="chip ${o.value === pagador ? "active" : ""}" data-value="${o.value}">${escapeHtml(o.label)}</button>`)
      .join("");
    const recs = egMes.filter((r) => r.pagadoPor === pagador && r.estado === "Pagado");
    const sinComp = recs.filter((r) => !r.tieneComprobante);
    $("#rep-socio-figs").innerHTML =
      figura("Pagó", formatCurrency(sum(recs))) +
      figura("Gastos", String(recs.length)) +
      figura("Sin comprobante", formatCurrency(sum(sinComp)), sinComp.length ? "warn" : "");
  }

  async function run(btn, fn) {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span>';
    try {
      await fn();
    } finally {
      busy = false;
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }

  pagadorEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-value]");
    if (!b) return;
    pagador = b.dataset.value;
    paint();
  });
  $("#rep-mes-btn").addEventListener("click", (e) => run(e.currentTarget, () => downloadMonthReport(repo, appState.activeMonth)));
  $("#rep-socio-btn").addEventListener("click", (e) => run(e.currentTarget, () => downloadMonthReport(repo, appState.activeMonth, pagador)));
  $("#rep-backup-btn").addEventListener("click", (e) => run(e.currentTarget, () => downloadBackup(repo)));
  $("#rep-prev-month").addEventListener("click", () => setActiveMonth(shiftMonthKey(appState.activeMonth, -1)));
  $("#rep-next-month").addEventListener("click", () => setActiveMonth(shiftMonthKey(appState.activeMonth, 1)));

  const unsubIng = repo.subscribeIngresos((r) => { ingresos = r; paint(); });
  const unsubEg = repo.subscribeEgresos((r) => { egresos = r; paint(); });
  const unsubState = onStateChange(paint);
  paint();

  return () => { unsubIng(); unsubEg(); unsubState(); };
}

function sum(records) {
  return records.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
