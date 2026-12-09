// ============================================================
// utils/socio-ui.js
// Identidad visual de cada socio: un color y un avatar con
// iniciales, iguales en TODAS las pantallas y gráficas. El color
// se guarda en el perfil (socios/{uid}.color); si no tiene, se usa
// uno de esta paleta. Ninguno es naranja/verde/rojo para no
// confundirse con los estados Pendiente/Pagado/Error.
// ============================================================

import { escapeHTML } from "./html.js";

export const PALETA_SOCIOS = ["#0a84ff", "#bf5af2", "#00a5a8"];

export function iniciales(nombre = "") {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const a = partes[0][0];
  const b = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (a + b).toUpperCase();
}

export function colorSocio(perfil, indice = 0) {
  return perfil?.color || PALETA_SOCIOS[indice % PALETA_SOCIOS.length];
}

// Avatar listo para insertar. El nombre va en title/aria-label para
// no depender solo del color (accesibilidad).
export function avatarHTML(perfil, { indice = 0, tam = 34 } = {}) {
  const nombre = escapeHTML(perfil?.nombre || "");
  return `<span class="socio-avatar" style="--socio:${colorSocio(perfil, indice)};--tam:${tam}px" title="${nombre}" aria-label="${nombre}">${escapeHTML(iniciales(perfil?.nombre))}</span>`;
}
