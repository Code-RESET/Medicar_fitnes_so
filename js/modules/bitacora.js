// ============================================================
// modules/bitacora.js — Bitácora
// Fase 1: vista provisional. Se construye en la fase 6.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderBitacora(container, ctx) {
  renderPendiente(container, {
    titulo: "Bitácora",
    icono: "list",
    fase: 6,
    descripcion: "Quién creó, editó o anuló qué y cuándo. También muestra los errores registrados.",
    puntos: [
      "Historial de cambios con antes / después",
      "Errores silenciosos capturados por la app",
    ],
  });
}
