// ============================================================
// modules/reportes.js — Reportes
// Fase 1: vista provisional. Se construye en la fase 5.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderReportes(container, ctx) {
  renderPendiente(container, {
    titulo: "Reportes",
    icono: "file",
    fase: 5,
    descripcion: "Exportación mensual y por socio.",
    puntos: [
      "PDF y Excel",
      "Respaldo descargable",
    ],
  });
}
