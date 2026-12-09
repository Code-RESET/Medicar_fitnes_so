// ============================================================
// modules/mis-gastos.js — Mis gastos
// Fase 1: vista provisional. Se construye en la fase 3.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderMisGastos(container, ctx) {
  renderPendiente(container, {
    titulo: "Mis gastos",
    icono: "user",
    fase: 3,
    descripcion: "Resumen personal: cuánto has gastado, en qué, qué has comprado y qué tienes pendiente.",
    puntos: [
      "Total del mes y acumulado del año",
      "Top conceptos, proveedores y categorías",
      "Tus pendientes por pagar",
    ],
  });
}
