// ============================================================
// modules/ajustes.js — Ajustes
// Fase 1: vista provisional. Se construye en la fase 6.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderAjustes(container, ctx) {
  renderPendiente(container, {
    titulo: "Ajustes",
    icono: "settings",
    fase: 6,
    descripcion: "Configuración del negocio.",
    puntos: [
      "Socios, colores y % de participación",
      "Mes de corte",
      "Respaldo",
    ],
  });
}
