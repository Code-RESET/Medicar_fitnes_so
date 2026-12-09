// ============================================================
// state.js
// Estado compartido mínimo entre módulos: usuario, perfil del
// socio y mes activo. Pub/sub simple, sin librerías externas.
// ============================================================

import { currentMonthKey } from "./utils/format.js";

const listeners = new Set();

export const appState = {
  user: null,
  perfil: null,
  activeMonth: currentMonthKey(),
};

export function setActiveMonth(monthKeyStr) {
  appState.activeMonth = monthKeyStr;
  notify();
}

export function onStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => fn(appState));
}
