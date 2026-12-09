// ============================================================
// modules/categorias.js — Categorías
// Fase 1: vista provisional. Se construye en la fase 5.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderCategorias(container, ctx) {
  renderPendiente(container, {
    titulo: "Categorías",
    icono: "tag",
    fase: 5,
    descripcion: "Catálogo de categorías de gasto, editable por el administrador.",
    puntos: [
      "Renta, Servicios, Sueldos, Insumos médicos, Equipo, Mantenimiento, Publicidad, Impuestos, Deudas, Otro",
    ],
  });
}
