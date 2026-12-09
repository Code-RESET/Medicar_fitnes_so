// ============================================================
// modules/ingresos.js — Ingresos
// Fase 1: vista provisional. Se construye en la fase 5.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderIngresos(container, ctx) {
  renderPendiente(container, {
    titulo: "Ingresos",
    icono: "income",
    fase: 5,
    descripcion: "Ingresos del consultorio y balance, igual que en la app v1.",
    puntos: [
      "Concepto, categoría, monto, fecha y forma de recepción",
      "Balance: ingresos − gastos (pagados y pendientes)",
    ],
  });
}
