// ============================================================
// components/aviso-cierre.js — franja "Mes cerrado" (v16)
//
// Se monta arriba de las listas de Egresos/Ingresos. Escucha si el mes
// visible está cerrado y avisa al módulo con onCambio(cerrado) para que
// oculte el botón + y no deje guardar. (Aunque alguien se brincara la
// pantalla, las reglas de Firestore lo rechazan igual.)
// ============================================================

import { appState, onStateChange } from "../state.js";
import { formatDate, monthLabel } from "../utils/format.js";
import { icon } from "../utils/icons.js";

export function montarAvisoCierre(el, repo, onCambio) {
  let mes = null;
  let unsub = null;

  function pintar(cierre) {
    if (!cierre) {
      el.hidden = true;
      el.innerHTML = "";
    } else {
      el.hidden = false;
      const cuando = cierre.cerradoEn ? ` el ${formatDate(cierre.cerradoEn)}` : "";
      el.innerHTML = `${icon("lock")}<span><strong>${monthLabel(mes)} está cerrado.</strong> Lo cerró ${escapeHtml(cierre.cerradoPorNombre || "un socio")}${cuando}. Para corregir algo, reábrelo en Reportes.</span>`;
    }
    onCambio(Boolean(cierre));
  }

  function sync() {
    if (appState.activeMonth === mes) return;
    mes = appState.activeMonth;
    if (unsub) unsub();
    pintar(null);
    unsub = repo.escucharCierre(mes, pintar);
  }

  el.className = "aviso-cierre";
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
