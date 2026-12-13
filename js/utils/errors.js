// ============================================================
// utils/errors.js — AVISO DE ERRORES SILENCIOSOS (obligatorio Code-Reset)
//
// Problema: si guardar un ingreso falla y nadie lo ve, ese dato
// "desaparece" sin que el socio se entere. Aquí:
//  1. Se atrapan errores globales (window.onerror y promesas sin catch).
//  2. Cada error se avisa en pantalla con un toast rojo.
//  3. Si ya hay negocio activo, se guarda en negocios/{id}/errores
//     para revisarlo después en Firebase Console (o avisar por n8n).
//
// No importa Firebase de forma estática: así la landing sigue
// cargando rápido. El guardado se conecta desde app.js con
// setErrorSink() en cuanto el socio entra.
// ============================================================

import { showToast } from "./toast.js";
import { APP_VERSION } from "./version.js";

let sink = null; // función async (registro) => guarda en Firestore
const pending = [];
const MAX_PENDING = 20; // evita crecer sin límite si un error se repite en bucle

export function setErrorSink(fn) {
  sink = fn;
  flush();
}

async function flush() {
  if (!sink) return;
  while (pending.length) {
    const r = pending[0];
    try {
      await sink(r);
      pending.shift();
    } catch (e) {
      // Último recurso: si ni el reporte se puede guardar (sin red),
      // queda en la cola y se reintenta con el siguiente error.
      console.error("No se pudo guardar el error:", e);
      return;
    }
  }
}

/**
 * Reporta un error: lo muestra al usuario y lo guarda.
 * @param {unknown} err  el error atrapado
 * @param {string} origen  dónde pasó, ej. "ingresos.guardar"
 * @param {string} [userMessage]  texto amigable para la pantalla
 */
export function reportError(err, origen, userMessage) {
  console.error(`[${origen}]`, err);
  showToast(userMessage || "Algo salió mal. Si se repite, avisa a soporte.", "error");
  if (pending.length < MAX_PENDING) {
    pending.push({
      origen: String(origen).slice(0, 100),
      mensaje: String(err?.message || err || "Error desconocido").slice(0, 1000),
      codigo: String(err?.code || "").slice(0, 100),
      version: APP_VERSION,
      agente: navigator.userAgent.slice(0, 300),
    });
  }
  flush();
}

window.addEventListener("error", (e) => {
  reportError(e.error || e.message, "window.onerror");
});
window.addEventListener("unhandledrejection", (e) => {
  reportError(e.reason, "promesa-sin-catch");
});
