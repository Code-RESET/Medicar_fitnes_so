// ============================================================
// modules/saldos.js — Saldos entre socios
// Fase 1: vista provisional. Se construye en la fase 5.
// Contrato de todo módulo: render(container, ctx) donde
// ctx = { user, perfil, modules }; puede devolver una función de
// limpieza (ej. cancelar suscripciones de Firestore).
// ============================================================

import { renderPendiente } from "../utils/pendiente.js";

export function renderSaldos(container, ctx) {
  renderPendiente(container, {
    titulo: "Saldos entre socios",
    icono: "swap",
    fase: 5,
    descripcion: "Quién adelantó dinero de su bolsa y cuánto se le debe.",
    puntos: [
      "Saldo neto: quién debe a quién",
      "Registro de reembolsos y liquidaciones",
    ],
  });
}
