// ============================================================
// utils/month-sub.js
// Suscripción a Firestore que se mueve con el mes visible.
//
// Por qué: antes cada pantalla descargaba TODO el historial y filtraba
// en el teléfono. Con 3 socios capturando a diario, en uno o dos años
// eso son miles de lecturas cada vez que alguien abre la app, y el plan
// gratuito de Firebase da 50 000 lecturas al día. Ahora se piden solo
// los documentos del rango de fechas que la pantalla necesita, y al
// cambiar de mes con las flechas se cambia la suscripción.
// ============================================================

import { appState, onStateChange } from "../state.js";
import { monthRange } from "./format.js";

/**
 * @param {Function} subscribe  repo.subscribeIngresos o repo.subscribeEgresos
 * @param {number} mesesAtras   cuántos meses antes del visible incluir
 * @param {Function} onData     recibe los registros del rango
 * @returns {Function} para cancelar todo
 */
export function suscribirPorMes(subscribe, mesesAtras, onData) {
  let mes = null;
  let unsub = null;
  function sync() {
    if (appState.activeMonth === mes) return; // mismo mes: no re-suscribir
    mes = appState.activeMonth;
    if (unsub) unsub();
    unsub = subscribe(onData, undefined, monthRange(mes, mesesAtras));
  }
  sync();
  const off = onStateChange(sync);
  return () => {
    off();
    if (unsub) unsub();
  };
}
