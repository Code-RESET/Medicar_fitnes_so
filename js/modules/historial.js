// ============================================================
// modules/historial.js — pestaña "Historial" (v16)
// Quién creó, editó o borró cada gasto, y quién cerró o reabrió meses.
// Paginado: carga 20 y "Ver más" pide 20 más a Firestore.
// ============================================================

import { monthLabel, formatCurrency, formatDate } from "../utils/format.js";
import { icon } from "../utils/icons.js";

const POR_PAGINA = 20;
const TEXTO = {
  crear: { verbo: "agregó", icono: "plus", clase: "h-crear" },
  editar: { verbo: "editó", icono: "edit", clase: "h-editar" },
  borrar: { verbo: "borró", icono: "trash", clase: "h-borrar" },
  "cerrar-mes": { verbo: "cerró el mes", icono: "lock", clase: "h-cierre" },
  "reabrir-mes": { verbo: "reabrió el mes", icono: "lock", clase: "h-cierre" },
};

export function renderHistorial(container, ctx) {
  const { repo } = ctx;
  let cuantos = POR_PAGINA;
  let unsub = null;

  container.innerHTML = `
    <div class="view-header"><h2 class="view-title">Historial</h2></div>
    <p class="text-dim historial-intro">Cada cambio queda registrado con quién lo hizo y cuándo. Nadie puede editar ni borrar este historial.</p>
    <div id="hist-lista" class="record-list"></div>
    <button type="button" id="hist-mas" class="btn btn-secondary btn-block ver-mas" hidden>Ver más</button>
  `;
  const lista = container.querySelector("#hist-lista");
  const masBtn = container.querySelector("#hist-mas");

  function pintar(entradas, hayMas) {
    if (!entradas.length) {
      lista.innerHTML = `<div class="empty-state card">${icon("history")}<h3>Sin cambios todavía</h3><p>Aquí aparecerá cada gasto que se agregue, edite o borre.</p></div>`;
      masBtn.hidden = true;
      return;
    }
    lista.innerHTML = entradas
      .map((h) => {
        const t = TEXTO[h.accion] || { verbo: h.accion, icono: "edit", clase: "" };
        const que = h.coleccion === "cierres" ? escapeHtml(mesLegible(h.docId)) : escapeHtml(h.descripcion || "(sin descripción)");
        const monto = h.coleccion !== "cierres" && h.monto ? ` · ${formatCurrency(h.monto)}` : "";
        const cuando = h.fecha ? `${formatDate(h.fecha)} ${horaCorta(h.fecha)}` : "guardando…";
        return `
        <div class="record-row card-solid historial-fila">
          <span class="historial-icono ${t.clase}">${icon(t.icono)}</span>
          <div class="record-main">
            <div class="record-title"><strong>${escapeHtml(h.nombre)}</strong> ${t.verbo} ${que}</div>
            <div class="record-meta"><span>${cuando}</span>${monto ? `<span>${monto}</span>` : ""}</div>
          </div>
        </div>`;
      })
      .join("");
    masBtn.hidden = !hayMas;
  }

  function escuchar() {
    if (unsub) unsub();
    unsub = repo.escucharHistorial(cuantos, pintar);
  }

  masBtn.addEventListener("click", () => {
    cuantos += POR_PAGINA;
    escuchar();
  });

  escuchar();
  return () => { if (unsub) unsub(); };
}

function horaCorta(fecha) {
  const d = typeof fecha?.toDate === "function" ? fecha.toDate() : new Date(fecha);
  return d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// "2026-12" -> "diciembre de 2026" (si no tiene ese formato, se deja igual)
function mesLegible(clave) {
  return /^\d{4}-\d{2}$/.test(clave || "") ? monthLabel(clave) : clave;
}
