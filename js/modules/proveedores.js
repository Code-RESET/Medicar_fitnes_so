// ============================================================
// modules/proveedores.js — Proveedores
// Fase 1: vista provisional. Se construye en la fase 5.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderProveedores(container, ctx) {
  renderPendiente(container, {
    titulo: "Proveedores",
    icono: "truck",
    fase: 5,
    descripcion: "Catálogo de proveedores y cuánto se les ha comprado.",
    puntos: [
      "Gasto acumulado por proveedor",
      "Qué socio le compra más a cada uno",
    ],
  });
}
