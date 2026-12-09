// ============================================================
// modules/comparativa.js — Comparativa de socios
// Fase 1: vista provisional. Se construye en la fase 4.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderComparativa(container, ctx) {
  renderPendiente(container, {
    titulo: "Comparativa de socios",
    icono: "users",
    fase: 4,
    descripcion: "Los tres socios lado a lado, por mes y acumulado.",
    puntos: [
      "Gasto de cada socio por mes y por categoría",
      "% del gasto de cada uno contra su % de participación",
      "Variación mes contra mes",
    ],
  });
}
