// ============================================================
// modules/gastos.js — Gastos y compras
// Fase 1: vista provisional. Se construye en la fase 3.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderGastos(container, ctx) {
  renderPendiente(container, {
    titulo: "Gastos y compras",
    icono: "expense",
    fase: 3,
    descripcion: "Registro de cada gasto o compra con el socio responsable, en menos de 20 segundos desde el celular.",
    puntos: [
      "Alta, edición y anulación (nada se borra)",
      "Detalle de artículos comprados",
      "Filtros por socio, mes, categoría, proveedor y estado",
      "Pagado / pendiente y quién lo pagó (caja común o bolsa propia)",
    ],
  });
}
