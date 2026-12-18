// ============================================================
// modules/dashboard.js
// Tarjetas de resumen del mes, comparativa mes a mes (Chart.js)
// desde el primer mes con datos, y desglose por categoría.
// ============================================================

import { formatCurrency, monthKey, monthLabel, shiftMonthKey, currentMonthKey } from "../utils/format.js";
import { icon } from "../utils/icons.js";
import { appState, setActiveMonth, onStateChange } from "../state.js";
import { suscribirPorMes } from "../utils/month-sub.js";
import { MOSTRAR_INGRESOS, MOSTRAR_POR_VENCER } from "../config.js";
import { pintarDeudas } from "../components/deudas.js";
import { pintarPorVencer } from "../components/por-vencer.js";

const MESES_GRAFICA = 6;

const PALETTE = ["#0a84ff", "#ff9f0a", "#30d158", "#bf5af2", "#64d2ff", "#ff375f", "#5e5ce6", "#ffd60a"];

export function renderDashboard(container, ctx) {
  const { repo } = ctx;
  let ingresos = [];
  let egresos = [];
  let chart = null;
  let ingresosReady = false;
  let egresosReady = false;

  container.innerHTML = `
    ${appState.userName ? `<p class="saludo">${saludoHora()}, <strong>${escapeSaludo(appState.userName)}</strong></p>` : ""}
    <div class="view-header">
      <h2 class="view-title">Inicio</h2>
      <div class="month-filter">
        <button type="button" id="dash-prev-month" aria-label="Mes anterior">${icon("chevronLeft")}</button>
        <span id="dash-month-label"></span>
        <button type="button" id="dash-next-month" aria-label="Mes siguiente">${icon("chevronRight")}</button>
      </div>
    </div>

    <div class="card breakdown-card vence-card" id="dash-vence" hidden></div>

    <div class="metrics-grid${MOSTRAR_INGRESOS ? "" : " tres"}" id="dash-metrics"></div>

    <div class="card breakdown-card socios-card">
      <h3>${icon("users")} ¿Quién puso dinero este mes?</h3>
      <div id="dash-socios"></div>
    </div>

    <div class="card breakdown-card socios-card">
      <h3>${icon("handshake")} ¿Quién le debe a quién?</h3>
      <div id="dash-deudas"></div>
    </div>

    <div class="card chart-card">
      <h3>Comparativa de los últimos 6 meses</h3>
      <div class="chart-wrap"><canvas id="dash-chart"></canvas></div>
    </div>

    <div class="breakdown-grid${MOSTRAR_INGRESOS ? "" : " una-col"}">
      <div class="card breakdown-card" ${MOSTRAR_INGRESOS ? "" : "hidden"}>
        <h3>Ingresos por categoría</h3>
        <div id="dash-breakdown-ingresos"></div>
      </div>
      <div class="card breakdown-card">
        <h3>Gastos por categoría</h3>
        <div id="dash-breakdown-egresos"></div>
      </div>
    </div>
  `;

  const monthLabelEl = container.querySelector("#dash-month-label");
  const metricsEl = container.querySelector("#dash-metrics");
  const breakdownIngEl = container.querySelector("#dash-breakdown-ingresos");
  const breakdownEgEl = container.querySelector("#dash-breakdown-egresos");
  const canvas = container.querySelector("#dash-chart");
  const sociosEl = container.querySelector("#dash-socios");
  const deudasEl = container.querySelector("#dash-deudas");
  const venceEl = container.querySelector("#dash-vence");

  function paintMonthLabel() {
    monthLabelEl.textContent = monthLabel(appState.activeMonth);
  }

  function paintMetrics() {
    const month = appState.activeMonth;
    const ingresosMes = ingresos.filter((r) => monthKey(r.fechaPercepcion) === month);
    const egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === month);

    const totalIngresos = sum(ingresosMes, "monto");
    const totalGastos = sum(egresosMes, "monto");
    const gastosPagados = sum(egresosMes.filter((r) => r.estado === "Pagado"), "monto");
    const gastosPendientes = sum(egresosMes.filter((r) => r.estado !== "Pagado"), "monto");
    const balance = totalIngresos - totalGastos;

    const sinComprobante = egresosMes.filter((r) => r.estado === "Pagado" && !r.tieneComprobante);

    // Con Ingresos oculto (config.js) se cambian esas 2 tarjetas por
    // "Sin comprobante" y "Socios con gastos", que sí sirven a la clínica.
    const tarjetaIngresos = MOSTRAR_INGRESOS
      ? `<div class="metric-card card fade-in-up">
        <span class="metric-label">${icon("income")} Ingresos del mes</span>
        <span class="metric-value">${formatCurrency(totalIngresos)}</span>
        <span class="metric-sub">${ingresosMes.length} registro${ingresosMes.length === 1 ? "" : "s"}</span>
      </div>`
      : `<div class="metric-card card fade-in-up">
        <span class="metric-label">${icon("receipt")} Sin comprobante</span>
        <span class="metric-value">${formatCurrency(sum(sinComprobante, "monto"))}</span>
        <span class="metric-sub">${sinComprobante.length} gasto${sinComprobante.length === 1 ? "" : "s"} pagado${sinComprobante.length === 1 ? "" : "s"} sin ticket</span>
      </div>`;
    const tarjetaBalance = MOSTRAR_INGRESOS
      ? `<div class="metric-card card fade-in-up ${balance >= 0 ? "balance-positive" : "balance-negative"}">
        <span class="metric-label">${icon("scale")} Balance del mes</span>
        <span class="metric-value">${formatCurrency(balance)}</span>
        <span class="metric-sub">Ingresos − gastos (pagados y pendientes)</span>
      </div>`
      : "";

    metricsEl.innerHTML = `
      ${tarjetaIngresos}
      <div class="metric-card card fade-in-up">
        <span class="metric-label">${icon("expense")} Gastos del mes</span>
        <span class="metric-value">${formatCurrency(totalGastos)}</span>
        <span class="metric-sub">${egresosMes.length} registro${egresosMes.length === 1 ? "" : "s"}</span>
      </div>
      <div class="metric-card card fade-in-up">
        <span class="metric-label">${icon("clock")} Pagado / pendiente</span>
        <span class="metric-value">${formatCurrency(gastosPagados)}</span>
        <span class="metric-sub">Pendiente: ${formatCurrency(gastosPendientes)}</span>
      </div>
      ${tarjetaBalance}
    `;
  }

  function paintBreakdown(el, records, amountKey, emptyLabel) {
    const totals = new Map();
    records.forEach((r) => {
      const cat = r.categoria || "Otro";
      totals.set(cat, (totals.get(cat) || 0) + (Number(r[amountKey]) || 0));
    });

    if (totals.size === 0) {
      el.innerHTML = `<p class="text-dim" style="font-size:0.86rem;">${emptyLabel}</p>`;
      return;
    }

    const total = [...totals.values()].reduce((a, b) => a + b, 0) || 1;
    const rows = [...totals.entries()].sort((a, b) => b[1] - a[1]);

    el.innerHTML = rows
      .map(([cat, amount], i) => {
        const pct = Math.round((amount / total) * 100);
        const color = PALETTE[i % PALETTE.length];
        return `
        <div class="breakdown-row-wrap">
          <div class="breakdown-row">
            <span class="breakdown-dot" style="background:${color}"></span>
            <span class="breakdown-name">${escapeHtml(cat)}</span>
            <span class="breakdown-amount">${formatCurrency(amount)}</span>
            <span class="breakdown-pct">${pct}%</span>
          </div>
          <div class="breakdown-bar-track">
            <div class="breakdown-bar-fill" style="width:${pct}%; background:${color};"></div>
          </div>
        </div>`;
      })
      .join("");
  }

  function paintChart() {
    if (!window.Chart) {
      canvas.replaceWith(Object.assign(document.createElement("p"), {
        className: "text-dim",
        style: "font-size:0.86rem; text-align:center; padding-top:40px;",
        textContent: "La gráfica necesita conexión a internet para cargar (Chart.js). Los totales de arriba siguen funcionando sin conexión.",
      }));
      return;
    }

    // Los últimos MESES_GRAFICA meses hasta el mes visible (aunque alguno
    // esté vacío), que es justo lo que se descargó de Firestore.
    const months = Array.from({ length: MESES_GRAFICA }, (_, i) => shiftMonthKey(appState.activeMonth, i - (MESES_GRAFICA - 1)));

    const labels = months.map((m) => {
      const [year, month] = m.split("-").map(Number);
      const monthName = new Date(year, month - 1, 1).toLocaleDateString("es-MX", { month: "short" });
      return `${monthName} '${String(year).slice(-2)}`;
    });
    const ingresosData = months.map((m) => sum(ingresos.filter((r) => monthKey(r.fechaPercepcion) === m), "monto"));
    const gastosData = months.map((m) => sum(egresos.filter((r) => monthKey(r.fechaVencimiento) === m), "monto"));

    const style = getComputedStyle(document.documentElement);
    const textDim = style.getPropertyValue("--text-dim").trim();
    const grid = style.getPropertyValue("--border").trim();

    if (chart) chart.destroy();
    chart = new window.Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          ...(MOSTRAR_INGRESOS ? [{ label: "Ingresos", data: ingresosData, backgroundColor: "#0a84ff", borderRadius: 6, maxBarThickness: 28 }] : []),
          { label: "Gastos", data: gastosData, backgroundColor: "#ff9f0a", borderRadius: 6, maxBarThickness: 28 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textDim, font: { family: "-apple-system, sans-serif" } } },
          tooltip: {
            callbacks: { label: (item) => ` ${item.dataset.label}: ${formatCurrency(item.raw)}` },
          },
        },
        scales: {
          x: { ticks: { color: textDim }, grid: { display: false } },
          y: { ticks: { color: textDim, callback: (v) => formatCurrency(v) }, grid: { color: grid } },
        },
      },
    });
  }

  // Lo que Angel pidió resolver: a fin de mes, cuánto puso cada socio
  // de su bolsa (con y sin comprobante) y cuánto salió de la caja.
  // Solo cuenta lo PAGADO: un gasto "Pendiente" todavía no es dinero que
  // alguien puso; se muestra aparte como "por pagar".
  function paintSocios() {
    const delMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === appState.activeMonth);
    const egresosMes = delMes.filter((r) => r.estado === "Pagado");
    const pendientesMes = delMes.filter((r) => r.estado !== "Pagado");
    const filas = [
      ...repo.socios().map((s) => ({ key: s.uid, nombre: s.nombre })),
      { key: "caja", nombre: "Caja del negocio" },
    ];
    // Lo que no cae en ninguna fila (sin dato, o un socio que ya salió del
    // negocio) se agrupa aquí para que los porcentajes sumen 100 %.
    const conocidos = new Set(filas.map((f) => f.key));
    const sinDato = egresosMes.filter((r) => !conocidos.has(r.pagadoPor));
    if (sinDato.length) filas.push({ key: "", nombre: "Otros / sin indicar" });

    const total = sum(egresosMes, "monto") || 1;
    sociosEl.innerHTML = filas
      .map((f, i) => {
        const recs = f.key ? egresosMes.filter((r) => r.pagadoPor === f.key) : sinDato;
        const monto = sum(recs, "monto");
        const sinComp = recs.filter((r) => !r.tieneComprobante);
        const montoSinComp = sum(sinComp, "monto");
        const pct = Math.round((monto / total) * 100);
        const color = f.key === "caja" ? "var(--text-faint)" : PALETTE[i % PALETTE.length];
        return `
        <div class="breakdown-row-wrap">
          <div class="breakdown-row">
            <span class="breakdown-dot" style="background:${color}"></span>
            <span class="breakdown-name">${escapeHtml(f.nombre)}</span>
            <span class="breakdown-amount">${formatCurrency(monto)}</span>
            <span class="breakdown-pct">${pct}%</span>
          </div>
          <div class="breakdown-bar-track">
            <div class="breakdown-bar-fill" style="width:${pct}%; background:${color};"></div>
          </div>
          <div class="socio-sub">
            ${recs.length} gasto${recs.length === 1 ? "" : "s"}
            ${sinComp.length
              ? `· <span class="receipt-tag missing" style="margin:0;">${sinComp.length} sin comprobante (${formatCurrency(montoSinComp)})</span>`
              : recs.length ? `· <span class="receipt-tag ok" style="margin:0;">todo con comprobante</span>` : ""}
          </div>
        </div>`;
      })
      .join("") +
      (pendientesMes.length
        ? `<p class="socio-sub" style="margin-top:10px;">Además hay ${pendientesMes.length} gasto${pendientesMes.length === 1 ? "" : "s"} por pagar (${formatCurrency(sum(pendientesMes, "monto"))}); no se cuentan hasta marcarlos como Pagado.</p>`
        : "");
  }

  function paintMonthDependent() {
    paintMetrics();
    paintSocios();
    const egresosMes = egresos.filter((r) => monthKey(r.fechaVencimiento) === appState.activeMonth);
    pintarDeudas(deudasEl, egresosMes, repo.socios());
    // El recordatorio solo tiene sentido viendo el mes actual.
    if (MOSTRAR_POR_VENCER && appState.activeMonth === currentMonthKey()) pintarPorVencer(venceEl, egresos);
    else venceEl.hidden = true;
    paintBreakdown(breakdownIngEl, ingresos.filter((r) => monthKey(r.fechaPercepcion) === appState.activeMonth), "monto", "Sin ingresos este mes.");
    paintBreakdown(breakdownEgEl, egresos.filter((r) => monthKey(r.fechaVencimiento) === appState.activeMonth), "monto", "Sin gastos este mes.");
  }

  // La gráfica se reconstruye cuando llegan datos nuevos. Al cambiar de
  // mes con las flechas, month-sub.js pide el nuevo rango a Firestore y
  // al llegar esos datos se vuelve a dibujar.
  function paintAll() {
    paintMonthDependent();
    if (ingresosReady && egresosReady) paintChart();
  }

  function recolorChart() {
    if (!chart) return;
    const style = getComputedStyle(document.documentElement);
    const textDim = style.getPropertyValue("--text-dim").trim();
    const grid = style.getPropertyValue("--border").trim();
    chart.options.plugins.legend.labels.color = textDim;
    chart.options.scales.x.ticks.color = textDim;
    chart.options.scales.y.ticks.color = textDim;
    chart.options.scales.y.grid.color = grid;
    chart.update();
  }

  container.querySelector("#dash-prev-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, -1));
  });
  container.querySelector("#dash-next-month").addEventListener("click", () => {
    setActiveMonth(shiftMonthKey(appState.activeMonth, 1));
  });

  // Inicio: mes visible + 5 anteriores (la gráfica muestra 6 meses).
  // Con Ingresos oculto ni siquiera se leen (ahorra lecturas de Firebase).
  const unsubIngresos = MOSTRAR_INGRESOS
    ? suscribirPorMes(repo.subscribeIngresos, MESES_GRAFICA - 1, (records) => {
        ingresos = records;
        ingresosReady = true;
        paintAll();
      })
    : (() => { ingresosReady = true; return () => {}; })();
  const unsubEgresos = suscribirPorMes(repo.subscribeEgresos, MESES_GRAFICA - 1, (records) => {
    egresos = records;
    egresosReady = true;
    paintAll();
  });
  const unsubState = onStateChange(() => {
    paintMonthLabel();
    paintMonthDependent();
  });
  document.addEventListener("medicar:theme-change", recolorChart);

  paintMonthLabel();
  paintMetrics();

  return () => {
    unsubIngresos();
    unsubEgresos();
    unsubState();
    document.removeEventListener("medicar:theme-change", recolorChart);
    if (chart) chart.destroy();
  };
}

function sum(records, key) {
  return records.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// v18: saludo según la hora del teléfono ("Buenos días, Efrén").
function saludoHora() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}
function escapeSaludo(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
